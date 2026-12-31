import { AdminOrganizationNotFoundError } from '#exceptions/platform_admin_errors'
import FeatureFlagOverride from '#models/feature_flag_override'
import Organization from '#models/organization'
import type OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import AiTokenQuotaService from '#services/ai_token_quota_service'
import OrganizationInvitationService from '#services/organization_invitation_service'
import { ADMIN_ORGANIZATIONS_PER_PAGE } from '#shared/constants/admin'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import {
  clampInt,
  escapeLike,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import type {
  AdminAiTokens,
  AdminOrganizationAiQuota,
  AiTokenSumsRow,
  AdminOrganizationDeletionFilter,
  AdminOrganizationFilters,
  AdminOrganizationRow,
  AdminOrganizationsPaginated,
} from '#shared/types/admin'
import type { SubscriptionStatus } from '#shared/types/billing'
import { PLAN_LIMITS, type PlanTier } from '#shared/types/plan'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

const PLANS: PlanTier[] = ['starter', 'pro', 'enterprise']
const DELETION_FILTERS: Exclude<AdminOrganizationDeletionFilter, ''>[] = ['pending', 'none']

/** Ligne brute de la liste : PostgreSQL rend `count(*)` et les `bigint` en chaînes. */
interface OrganizationListRow {
  id: number
  name: string
  slug: string
  plan: PlanTier
  subscription_status: SubscriptionStatus | null
  member_count: string | number
  boat_count: string | number
  storage_used_bytes: string | number
  created_at: Date
  deletion_requested_at: Date | null
}

/** Ce que la fiche lit, avant mise en forme par le transformer. */
export interface AdminOrganizationRecord {
  organization: Organization
  members: OrganizationMembership[]
  boatCount: number
  aiTokens: AdminAiTokens
  aiQuota: AdminOrganizationAiQuota
  flagOverrides: FeatureFlagOverride[]
  /** Invitation en attente, lue seulement si l'organisation n'a aucun membre (#1152). */
  ownerInvitation: OrganizationInvitation | null
}

function toIso(value: Date | null): string | null {
  return value ? (DateTime.fromJSDate(value).toISO() ?? null) : null
}

/**
 * Écran Organisations du back-office plateforme (#1123) : liste et fiche en
 * lecture seule, toutes organisations confondues, **démo publique exclue**
 * (recréée chaque nuit, elle n'est pas un client).
 */
@inject()
export default class AdminOrganizationService {
  constructor(
    private aiTokenQuotaService: AiTokenQuotaService,
    private invitationService: OrganizationInvitationService
  ) {}

  normalizeFilters(qs: Record<string, unknown>): AdminOrganizationFilters {
    return {
      q: (toTrimmedStringOrUndefined(qs.q) ?? '').slice(0, 100),
      plan: normalizeEnum(qs.plan, PLANS, '' as const),
      deletion: normalizeEnum(qs.deletion, DELETION_FILTERS, '' as const),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  async search(filters: AdminOrganizationFilters): Promise<AdminOrganizationsPaginated> {
    const query = db
      .from('organizations')
      .leftJoin('subscriptions', 'subscriptions.organization_id', 'organizations.id')
      .whereNot('organizations.slug', DEMO_ORG_SLUG)
      .select(
        'organizations.id',
        'organizations.name',
        'organizations.slug',
        'organizations.plan',
        'organizations.storage_used_bytes',
        'organizations.created_at',
        'organizations.deletion_requested_at',
        'subscriptions.status as subscription_status'
      )
      .select(
        db
          .from('organization_memberships')
          .count('*')
          .whereColumn('organization_memberships.organization_id', 'organizations.id')
          .as('member_count'),
        db
          .from('boats')
          .count('*')
          .whereColumn('boats.organization_id', 'organizations.id')
          .whereNull('boats.deleted_at')
          .as('boat_count')
      )

    if (filters.q) {
      const needle = `%${escapeLike(filters.q)}%`
      query.where((sub) => {
        sub.whereILike('organizations.name', needle).orWhereILike('organizations.slug', needle)
      })
    }
    if (filters.plan) query.where('organizations.plan', filters.plan)
    if (filters.deletion === 'pending') query.whereNotNull('organizations.deletion_requested_at')
    if (filters.deletion === 'none') query.whereNull('organizations.deletion_requested_at')

    query.orderBy('organizations.created_at', 'desc').orderBy('organizations.id', 'desc')

    const paginator = await query.paginate(filters.page, ADMIN_ORGANIZATIONS_PER_PAGE)
    const rows = paginator.all() as OrganizationListRow[]

    return {
      data: rows.map((row) => this.#toRow(row)),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  async find(id: number, now: DateTime = DateTime.now()): Promise<AdminOrganizationRecord> {
    const organization = await Organization.query()
      .select(
        'id',
        'name',
        'slug',
        'plan',
        'type',
        'fleetSize',
        'currency',
        'requireTwoFactor',
        'ssoDomain',
        'storageUsedBytes',
        'createdAt',
        'deletionRequestedAt'
      )
      .where('id', id)
      .whereNot('slug', DEMO_ORG_SLUG)
      .preload('subscription', (sub) =>
        sub.select(
          'id',
          'organizationId',
          'status',
          'planTier',
          'billingInterval',
          'cancelAtPeriodEnd',
          'currentPeriodEnd',
          'discountPercentOff',
          'discountEnd',
          'hasPaymentMethod'
        )
      )
      .preload('modules', (sub) =>
        sub.select('id', 'organizationId', 'module', 'source', 'quantity').orderBy('module', 'asc')
      )
      .first()
    if (!organization) throw new AdminOrganizationNotFoundError()

    const month = now.toFormat('yyyy-MM')
    const [members, boatCount, aiTokensUsed, aiQuotaOverride, flagOverrides] = await Promise.all([
      OrganizationMembership.query()
        .select('id', 'userId', 'organizationId', 'role', 'createdAt')
        .where('organizationId', organization.id)
        .preload('user', (sub) => sub.select('id', 'fullName', 'email'))
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc'),
      this.#count(
        db.from('boats').where('organization_id', organization.id).whereNull('deleted_at')
      ),
      this.#aiTokens(organization.id, month),
      this.aiTokenQuotaService.activeOverride(organization.id, now),
      FeatureFlagOverride.query()
        .select('id', 'flag', 'organizationId', 'enabled')
        .where('organizationId', organization.id)
        .orderBy('flag', 'asc'),
    ])

    return {
      organization,
      members,
      boatCount,
      aiTokens: { month, ...aiTokensUsed },
      aiQuota: {
        planLimit: PLAN_LIMITS[organization.plan].aiTokensPerMonth,
        // Sans plafond de plan, une surcharge restante n'a pas d'effet (#1140).
        override: PLAN_LIMITS[organization.plan].aiTokensPerMonth === null ? null : aiQuotaOverride,
      },
      flagOverrides,
      ownerInvitation:
        members.length === 0 ? await this.invitationService.latestPending(organization.id) : null,
    }
  }

  #toRow(row: OrganizationListRow): AdminOrganizationRow {
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      plan: row.plan,
      subscriptionStatus: row.subscription_status,
      memberCount: Number(row.member_count),
      boatCount: Number(row.boat_count),
      storageUsedBytes: Number(row.storage_used_bytes),
      createdAt: toIso(row.created_at) ?? '',
      deletionRequestedAt: toIso(row.deletion_requested_at),
    }
  }

  async #aiTokens(
    organizationId: number,
    month: string
  ): Promise<Pick<AdminAiTokens, 'used' | 'byokUsed'>> {
    const row: AiTokenSumsRow | null = await db
      .from('ai_token_usages')
      .where('organization_id', organizationId)
      .where('month', month)
      .sum('tokens_used as used')
      .sum('byok_tokens_used as byok_used')
      .first()
    return { used: Number(row?.used ?? 0), byokUsed: Number(row?.byok_used ?? 0) }
  }

  async #count(query: ReturnType<typeof db.from>): Promise<number> {
    const row: { total: string | number } | null = await query.count('* as total').first()
    return Number(row?.total ?? 0)
  }
}
