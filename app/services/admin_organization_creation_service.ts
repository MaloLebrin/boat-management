import {
  AdminOrganizationHasMembersError,
  AdminOrganizationNotFoundError,
  AdminOrganizationPendingDeletionError,
  AdminOwnerEmailNotAllowedError,
} from '#exceptions/platform_admin_errors'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import EmailQueueService from '#services/email_queue_service'
import OrganizationInvitationService from '#services/organization_invitation_service'
import OrganizationService from '#services/organization_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import { isPgIntegerId } from '#shared/helpers/query'
import type {
  AdminOrganizationCreateInput,
  AdminOwnerInvitationInput,
  PlatformAdminActionInput,
  PlatformAdminActor,
} from '#shared/types/admin'
import env from '#start/env'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/** Nom de l'invitant dans l'e-mail : la plateforme, jamais l'admin qui agit. */
const INVITER_NAME = 'FleetAi'

/**
 * Création d'une organisation cliente depuis le back-office (#1152), et
 * invitation de son futur responsable.
 *
 * Aucun compte n'est créé ici : l'organisation naît sans membre, avec une
 * invitation au rôle `admin`. Le responsable crée son compte depuis le lien
 * (`/invitations/accept`, #1112) — adresse vérifiée d'office, mot de passe
 * qu'il choisit lui-même — ou, s'il a déjà un compte, se connecte et accepte.
 * L'admin plateforme ne voit donc jamais de mot de passe ni de jeton.
 *
 * Chaque écriture se consigne au journal par `PlatformAdminActionService
 * .record()` dans sa transaction. L'e-mail est mis en file **dans** la
 * transaction, après le journal, sur une autre connexion : s'il échoue, tout
 * est annulé — voir `AdminUserSupportService`.
 *
 * Le plan n'est jamais choisi ici : `organizations.plan` n'est écrit que par
 * Stripe (`SubscriptionService.applyOrgPlan()`).
 */
@inject()
export default class AdminOrganizationCreationService {
  constructor(
    private organizationService: OrganizationService,
    private invitationService: OrganizationInvitationService,
    private emailQueue: EmailQueueService,
    private platformAdminActionService: PlatformAdminActionService
  ) {}

  /** Crée l'organisation et invite son responsable. Rend l'organisation créée. */
  async create(
    input: AdminOrganizationCreateInput,
    actor: PlatformAdminActor
  ): Promise<Organization> {
    this.#assertEmailAllowed(input.email)

    const organization = await db.transaction(async (trx) => {
      const created = await this.organizationService.createForSignup(
        {
          name: input.organizationName,
          type: input.organizationType ?? null,
          fleetSize: input.fleetSize ?? null,
        },
        trx
      )
      await this.#record(
        actor,
        created.id,
        { action: 'organizationCreated', metadata: { before: null, after: created.name } },
        trx
      )
      await this.#invite(created, input, null, actor, trx)
      return created
    })

    this.#log('organization created', organization.id, actor)
    return organization
  }

  /**
   * (Ré)invite le responsable d'une organisation encore sans membre : lien
   * expiré, e-mail perdu, mauvaise adresse. L'invitation précédente est
   * annulée. Refusée dès qu'un membre existe : on passe alors par le
   * transfert de propriété.
   *
   * Le contrôle des membres est fiable sous le verrou de l'organisation : une
   * acceptation prend le même verrou avant d'ajouter le membre
   * (`OrganizationInvitationService.lockForJoin`), puis relit l'invitation —
   * annulée ici, elle est refusée.
   */
  async inviteOwner(
    organizationId: number,
    input: AdminOwnerInvitationInput,
    actor: PlatformAdminActor
  ): Promise<void> {
    this.#assertEmailAllowed(input.email)

    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      const member = await OrganizationMembership.query({ client: trx })
        .select('id')
        .where('organizationId', organization.id)
        .first()
      if (member) throw new AdminOrganizationHasMembersError()

      const previous = await this.invitationService.latestPending(organization.id, trx)
      await this.#invite(organization, input, previous?.email ?? null, actor, trx)
    })

    this.#log('owner invited', organizationId, actor)
  }

  /** Invitation `admin`, entrée au journal, puis e-mail en file, dans la langue choisie. */
  async #invite(
    organization: Organization,
    { email, locale }: AdminOwnerInvitationInput,
    previousEmail: string | null,
    actor: PlatformAdminActor,
    trx: TransactionClientContract
  ): Promise<void> {
    const { plainToken } = await this.invitationService.createOwnerInvitation(
      organization.id,
      email,
      trx
    )
    await this.#record(
      actor,
      organization.id,
      { action: 'organizationOwnerInvited', metadata: { before: previousEmail, after: email } },
      trx
    )
    await this.emailQueue.sendInvitation({
      to: email,
      organizationId: organization.id,
      inviterName: INVITER_NAME,
      orgName: organization.name,
      acceptUrl: `${env.get('APP_URL')}/invitations/accept?token=${plainToken}`,
      branding: null,
      locale,
    })
  }

  /** Le compte démo public ne reçoit rien et ne devient responsable de rien. */
  #assertEmailAllowed(email: string): void {
    if (email.trim().toLowerCase() === DEMO_EMAIL) {
      throw new AdminOwnerEmailNotAllowedError()
    }
  }

  /**
   * L'organisation, verrouillée jusqu'à la fin de la transaction : deux envois
   * concurrents passent l'un après l'autre. `FOR NO KEY UPDATE` laisse passer
   * les insertions qui la référencent — voir `AdminUserSupportService.#lockTarget`.
   */
  async #lockOrganization(
    organizationId: number,
    trx: TransactionClientContract
  ): Promise<Organization> {
    if (!isPgIntegerId(organizationId)) throw new AdminOrganizationNotFoundError()
    const query = Organization.query({ client: trx })
      .select('id', 'name', 'deletionRequestedAt')
      .where('id', organizationId)
      .whereNot('slug', DEMO_ORG_SLUG)
    query.knexQuery.forNoKeyUpdate()
    const organization = await query.first()
    if (!organization) throw new AdminOrganizationNotFoundError()
    if (organization.deletionRequestedAt !== null) throw new AdminOrganizationPendingDeletionError()
    return organization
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

  #log(event: string, organizationId: number, actor: PlatformAdminActor): void {
    logger.info(
      { organizationId, adminUserId: actor.userId },
      `AdminOrganizationCreationService: ${event}`
    )
  }
}
