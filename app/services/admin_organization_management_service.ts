import {
  AdminAiQuotaOverrideInvalidExpiryError,
  AdminAiQuotaOverrideInvalidTokensError,
  AdminAiQuotaOverrideNotApplicableError,
  AdminAiQuotaOverrideNotFoundError,
  AdminOrganizationMemberNotFoundError,
  AdminOrganizationNotFoundError,
  AdminOrganizationPendingDeletionError,
  AdminOwnershipAlreadyAdminError,
  AdminOwnershipIneligibleMemberError,
} from '#exceptions/platform_admin_errors'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import AiTokenQuotaService from '#services/ai_token_quota_service'
import OrganizationMemberService from '#services/organization_member_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import {
  ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS,
  ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS,
} from '#shared/constants/admin'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import { isPgIntegerId } from '#shared/helpers/query'
import type {
  AdminAiQuotaOverrideInput,
  AdminOwnershipTransferInput,
  PlatformAdminActionInput,
  PlatformAdminActor,
} from '#shared/types/admin'
import type { OrgRole } from '#shared/types/organization'
import { PLAN_LIMITS } from '#shared/types/plan'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

/** Rôles qui ne reçoivent jamais la propriété : le propriétaire de bateau est un client externe. */
const INELIGIBLE_ROLES: ReadonlySet<OrgRole> = new Set(['boat_owner'])

/**
 * Gestion d'une organisation depuis la fiche `/admin/organizations/:id`
 * (#1140) : transfert de propriété et surcharge temporaire du quota IA.
 *
 * Chaque action relit l'organisation **dans sa transaction**, verrouillée,
 * applique les garde-fous, écrit, puis se consigne au journal par
 * `PlatformAdminActionService.record()` (cible `organization`) dans cette même
 * transaction : une action sans trace n'est jamais validée.
 *
 * Garde-fous communs : démo introuvable (404, comme la fiche), organisation
 * à la suppression programmée refusée.
 *
 * « Propriétaire » = rôle `admin` de l'organisation : le modèle n'a pas
 * d'autre notion de propriété. Le transfert **ajoute** un admin et ne
 * rétrograde personne : l'ancien propriétaire garde son rôle, l'organisation
 * le retire elle-même depuis ses réglages.
 *
 * Le plan n'est jamais touché ici : `organizations.plan` n'est écrit que par
 * Stripe (`SubscriptionService.applyOrgPlan()`).
 */
@inject()
export default class AdminOrganizationManagementService {
  constructor(
    private organizationMemberService: OrganizationMemberService,
    private aiTokenQuotaService: AiTokenQuotaService,
    private platformAdminActionService: PlatformAdminActionService
  ) {}

  /** Donne le rôle `admin` à un membre existant de l'organisation. */
  async transferOwnership(
    organizationId: number,
    input: AdminOwnershipTransferInput,
    actor: PlatformAdminActor
  ): Promise<void> {
    const { membership, fromRole } = await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      const target = await this.#lockMembership(organization.id, input.userId, trx)
      if (target.role === 'admin') throw new AdminOwnershipAlreadyAdminError()
      if (
        INELIGIBLE_ROLES.has(target.role) ||
        target.user.anonymizedAt !== null ||
        target.user.suspendedAt !== null
      ) {
        throw new AdminOwnershipIneligibleMemberError()
      }

      const previous = await this.organizationMemberService.promoteToAdmin(target, trx)
      await this.#record(
        actor,
        organization.id,
        {
          action: 'organizationOwnershipTransferred',
          metadata: { before: previous, after: 'admin', userId: target.userId },
        },
        trx
      )
      return { membership: target, fromRole: previous }
    })

    // Après commit : le listener écrit des notifications (membre + admins).
    await this.organizationMemberService.notifyRoleChanged(membership, fromRole)
    this.#log('ownership transferred', organizationId, actor, { userId: input.userId })
  }

  /** Pose (ou remplace) la surcharge du quota IA jusqu'à la fin de `expiresOn` (UTC). */
  async setAiQuotaOverride(
    organizationId: number,
    input: AdminAiQuotaOverrideInput,
    actor: PlatformAdminActor,
    now: DateTime = DateTime.now()
  ): Promise<void> {
    const expiresAt = this.#expiresAt(input.expiresOn, now)

    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      const planLimit = PLAN_LIMITS[organization.plan].aiTokensPerMonth
      if (planLimit === null) throw new AdminAiQuotaOverrideNotApplicableError()
      if (
        !Number.isSafeInteger(input.tokensPerMonth) ||
        input.tokensPerMonth <= planLimit ||
        input.tokensPerMonth > ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS
      ) {
        throw new AdminAiQuotaOverrideInvalidTokensError()
      }

      const previous = await this.aiTokenQuotaService.activeOverride(organization.id, now)
      await trx
        .insertQuery()
        .table('organization_ai_quota_overrides')
        .insert({
          organization_id: organization.id,
          tokens_per_month: input.tokensPerMonth,
          expires_at: expiresAt.toJSDate(),
          created_by: actor.userId,
          created_at: now.toJSDate(),
          updated_at: now.toJSDate(),
        })
        .knexQuery.onConflict('organization_id')
        .merge(['tokens_per_month', 'expires_at', 'created_by', 'created_at', 'updated_at'])

      await this.#record(
        actor,
        organization.id,
        {
          action: 'organizationAiQuotaOverrideSet',
          metadata: {
            before: previous?.tokensPerMonth ?? null,
            after: input.tokensPerMonth,
            expiresAt: expiresAt.toISO() ?? undefined,
          },
        },
        trx
      )
    })
    this.#log('ai quota override set', organizationId, actor, {
      tokensPerMonth: input.tokensPerMonth,
      expiresAt: expiresAt.toISO(),
    })
  }

  /** Retire la surcharge active avant son terme : retour au plafond du plan. */
  async removeAiQuotaOverride(
    organizationId: number,
    actor: PlatformAdminActor,
    now: DateTime = DateTime.now()
  ): Promise<void> {
    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      const previous = await this.aiTokenQuotaService.activeOverride(organization.id, now)
      if (!previous) throw new AdminAiQuotaOverrideNotFoundError()

      // Une ligne expirée part aussi : elle n'avait plus d'effet.
      await trx
        .from('organization_ai_quota_overrides')
        .where('organization_id', organization.id)
        .delete()
      await this.#record(
        actor,
        organization.id,
        {
          action: 'organizationAiQuotaOverrideRemoved',
          metadata: { before: previous.tokensPerMonth, after: null },
        },
        trx
      )
    })
    this.#log('ai quota override removed', organizationId, actor)
  }

  /**
   * Fin de la surcharge : la fin du jour choisi, en UTC. Le jour même est
   * admis ; pas un jour passé, ni au-delà de `ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS`.
   */
  #expiresAt(expiresOn: string, now: DateTime): DateTime {
    const day = DateTime.fromFormat(expiresOn, 'yyyy-MM-dd', { zone: 'utc' })
    if (!day.isValid) throw new AdminAiQuotaOverrideInvalidExpiryError()
    const today = now.toUTC().startOf('day')
    const latest = today.plus({ days: ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS })
    if (day < today || day > latest) throw new AdminAiQuotaOverrideInvalidExpiryError()
    return day.endOf('day')
  }

  /**
   * L'organisation, verrouillée jusqu'à la fin de la transaction : deux
   * actions concurrentes sur la même fiche passent l'une après l'autre.
   * `FOR NO KEY UPDATE` laisse passer les insertions qui la référencent
   * (journal, adhésions…) — voir `AdminUserSupportService.#lockTarget`.
   */
  async #lockOrganization(
    organizationId: number,
    trx: TransactionClientContract
  ): Promise<Organization> {
    if (!isPgIntegerId(organizationId)) throw new AdminOrganizationNotFoundError()
    const query = Organization.query({ client: trx })
      .select('id', 'plan', 'deletionRequestedAt')
      .where('id', organizationId)
      .whereNot('slug', DEMO_ORG_SLUG)
    query.knexQuery.forNoKeyUpdate()
    const organization = await query.first()
    if (!organization) throw new AdminOrganizationNotFoundError()
    if (organization.deletionRequestedAt !== null) throw new AdminOrganizationPendingDeletionError()
    return organization
  }

  async #lockMembership(
    organizationId: number,
    userId: number,
    trx: TransactionClientContract
  ): Promise<OrganizationMembership> {
    if (!isPgIntegerId(userId)) throw new AdminOrganizationMemberNotFoundError()
    const query = OrganizationMembership.query({ client: trx })
      .where('organizationId', organizationId)
      .where('userId', userId)
      .preload('user', (sub) =>
        sub.select('id', 'fullName', 'email', 'anonymizedAt', 'suspendedAt')
      )
    query.knexQuery.forNoKeyUpdate()
    const membership = await query.first()
    if (!membership) throw new AdminOrganizationMemberNotFoundError()
    return membership
  }

  #record(
    actor: PlatformAdminActor,
    organizationId: number,
    entry: Pick<PlatformAdminActionInput, 'action' | 'metadata'>,
    trx: TransactionClientContract
  ): Promise<void> {
    return this.platformAdminActionService.record(
      actor,
      {
        ...entry,
        targetType: 'organization',
        targetId: String(organizationId),
        organizationId,
      },
      trx
    )
  }

  #log(
    event: string,
    organizationId: number,
    actor: PlatformAdminActor,
    details: Record<string, unknown> = {}
  ): void {
    logger.info(
      { organizationId, adminUserId: actor.userId, ...details },
      `AdminOrganizationManagementService: ${event}`
    )
  }
}
