import { AdminUserNotFoundError } from '#exceptions/platform_admin_errors'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import UserSsoIdentity from '#models/user_sso_identity'
import AccountService from '#services/account_service'
import UserSessionService from '#services/user_session_service'
import { ADMIN_USERS_PER_PAGE } from '#shared/constants/admin'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import {
  clampInt,
  escapeLike,
  isPgIntegerId,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import type {
  AdminUserAnonymizedFilter,
  AdminUserFilters,
  AdminUserFlagFilter,
  AdminUserOrganizationRef,
  AdminUserRow,
  AdminUsersPaginated,
} from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { DatabaseQueryBuilderContract } from '@adonisjs/lucid/types/querybuilder'
import { DateTime } from 'luxon'

const FLAG_FILTERS: Exclude<AdminUserFlagFilter, ''>[] = ['yes', 'no']
const ANONYMIZED_FILTERS: Exclude<AdminUserAnonymizedFilter, ''>[] = ['include', 'only']

/** Ligne brute de la liste : les booléens calculés arrivent tels quels de PostgreSQL. */
interface UserListRow {
  id: number
  full_name: string | null
  email: string
  is_platform_admin: boolean
  two_factor_enabled: boolean
  has_sso: boolean
  last_login_at: Date | null
  created_at: Date
  anonymized_at: Date | null
  suspended_at: Date | null
  deletion_requested_at: Date | null
}

/** Ce que la fiche lit, avant mise en forme par le transformer. */
export interface AdminUserRecord {
  user: User
  memberships: OrganizationMembership[]
  ssoIdentities: UserSsoIdentity[]
  sessions: { active: number; lastSeenAt: string | null }
  /** Organisations actives dont le compte est le seul admin (#1139). */
  deletionBlockedBy: string[]
}

function toIso(value: Date | null): string | null {
  return value ? (DateTime.fromJSDate(value).toISO() ?? null) : null
}

/** 2FA active : secret posé **et** confirmé, comme `User.hasTwoFactorEnabled`. */
const TWO_FACTOR_SQL =
  '(users.two_factor_confirmed_at is not null and users.two_factor_secret is not null)'
const HAS_SSO_SQL =
  'exists (select 1 from user_sso_identities where user_sso_identities.user_id = users.id)'

/**
 * Écran Utilisateurs du back-office plateforme (#1124) : retrouver un compte
 * par e-mail et voir ses organisations, en lecture seule — les actions de
 * support vivent dans `AdminUserSupportService` (#1135). Le compte démo est
 * toujours exclu, les comptes anonymisés le sont par défaut.
 *
 * Colonnes explicites : ni hash de mot de passe, ni secret TOTP, ni code de
 * secours, ni jeton ne sortent d'ici.
 */
@inject()
export default class AdminUserService {
  constructor(
    private userSessionService: UserSessionService,
    private accountService: AccountService
  ) {}

  normalizeFilters(qs: Record<string, unknown>): AdminUserFilters {
    return {
      q: (toTrimmedStringOrUndefined(qs.q) ?? '').slice(0, 100),
      twoFactor: normalizeEnum(qs.twoFactor, FLAG_FILTERS, '' as const),
      sso: normalizeEnum(qs.sso, FLAG_FILTERS, '' as const),
      platformAdmin: normalizeEnum(qs.platformAdmin, FLAG_FILTERS, '' as const),
      anonymized: normalizeEnum(qs.anonymized, ANONYMIZED_FILTERS, '' as const),
      suspended: normalizeEnum(qs.suspended, FLAG_FILTERS, '' as const),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  async search(filters: AdminUserFilters): Promise<AdminUsersPaginated> {
    const query = db
      .from('users')
      .whereNot('users.email', DEMO_EMAIL)
      .select(
        'users.id',
        'users.full_name',
        'users.email',
        'users.is_platform_admin',
        'users.last_login_at',
        'users.created_at',
        'users.anonymized_at',
        'users.suspended_at',
        'users.deletion_requested_at'
      )
      .select(db.raw(`${TWO_FACTOR_SQL} as two_factor_enabled`))
      .select(db.raw(`${HAS_SSO_SQL} as has_sso`))

    if (filters.q) {
      const needle = `%${escapeLike(filters.q)}%`
      query.where((sub) => {
        sub.whereILike('users.email', needle).orWhereILike('users.full_name', needle)
      })
    }
    this.#applyFlag(query, filters.twoFactor, TWO_FACTOR_SQL)
    this.#applyFlag(query, filters.sso, HAS_SSO_SQL)
    if (filters.platformAdmin) {
      query.where('users.is_platform_admin', filters.platformAdmin === 'yes')
    }
    if (filters.anonymized === '') query.whereNull('users.anonymized_at')
    if (filters.anonymized === 'only') query.whereNotNull('users.anonymized_at')
    if (filters.suspended === 'yes') query.whereNotNull('users.suspended_at')
    if (filters.suspended === 'no') query.whereNull('users.suspended_at')

    query.orderBy('users.created_at', 'desc').orderBy('users.id', 'desc')

    const paginator = await query.paginate(filters.page, ADMIN_USERS_PER_PAGE)
    const rows = paginator.all() as UserListRow[]
    const organizations = await this.#organizationsOf(rows.map((row) => row.id))

    return {
      data: rows.map((row) => this.#toRow(row, organizations.get(row.id) ?? [])),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  async find(id: number): Promise<AdminUserRecord> {
    if (!isPgIntegerId(id)) throw new AdminUserNotFoundError()
    const user = await User.query()
      .select(
        'id',
        'fullName',
        'email',
        'locale',
        'emailVerifiedAt',
        'twoFactorSecret',
        'twoFactorConfirmedAt',
        'isPlatformAdmin',
        'createdAt',
        'lastLoginAt',
        'deletionRequestedAt',
        'anonymizedAt',
        'suspendedAt'
      )
      .where('id', id)
      .whereNot('email', DEMO_EMAIL)
      .first()
    if (!user) throw new AdminUserNotFoundError()

    const [memberships, ssoIdentities, activeSessions, deletionBlockedBy] = await Promise.all([
      OrganizationMembership.query()
        .select('id', 'userId', 'organizationId', 'role', 'createdAt')
        .where('userId', user.id)
        .whereHas('organization', (sub) => sub.whereNot('slug', DEMO_ORG_SLUG))
        .preload('organization', (sub) => sub.select('id', 'name', 'plan'))
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc'),
      UserSsoIdentity.query()
        .select('id', 'userId', 'provider', 'createdAt', 'lastLoginAt')
        .where('userId', user.id)
        .orderBy('createdAt', 'asc'),
      this.userSessionService.listActive(user.id, null),
      user.anonymizedAt ? Promise.resolve([]) : this.accountService.lastAdminOfActive(user.id),
    ])

    return {
      user,
      memberships,
      ssoIdentities,
      sessions: {
        active: activeSessions.length,
        lastSeenAt: activeSessions[0]?.lastSeenAt ?? null,
      },
      deletionBlockedBy,
    }
  }

  #applyFlag(query: DatabaseQueryBuilderContract, filter: AdminUserFlagFilter, sql: string) {
    if (filter === 'yes') query.whereRaw(sql)
    if (filter === 'no') query.whereRaw(`not ${sql}`)
  }

  /** Organisations des comptes d'une page, en une requête (démo exclue). */
  async #organizationsOf(userIds: number[]): Promise<Map<number, AdminUserOrganizationRef[]>> {
    const byUser = new Map<number, AdminUserOrganizationRef[]>()
    if (userIds.length === 0) return byUser

    const rows: Array<{ user_id: number; id: number; name: string }> = await db
      .from('organization_memberships')
      .join('organizations', 'organizations.id', 'organization_memberships.organization_id')
      .whereIn('organization_memberships.user_id', userIds)
      .whereNot('organizations.slug', DEMO_ORG_SLUG)
      .orderBy('organizations.name', 'asc')
      .select('organization_memberships.user_id', 'organizations.id', 'organizations.name')

    for (const row of rows) {
      const list = byUser.get(row.user_id) ?? []
      list.push({ id: row.id, name: row.name })
      byUser.set(row.user_id, list)
    }
    return byUser
  }

  #toRow(row: UserListRow, organizations: AdminUserOrganizationRef[]): AdminUserRow {
    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      organizations,
      twoFactorEnabled: Boolean(row.two_factor_enabled),
      hasSso: Boolean(row.has_sso),
      isPlatformAdmin: Boolean(row.is_platform_admin),
      lastLoginAt: toIso(row.last_login_at),
      createdAt: toIso(row.created_at) ?? '',
      anonymizedAt: toIso(row.anonymized_at),
      suspendedAt: toIso(row.suspended_at),
      deletionScheduledFor:
        row.deletion_requested_at && !row.anonymized_at
          ? this.accountService.purgeDateOf(DateTime.fromJSDate(row.deletion_requested_at)).toISO()
          : null,
    }
  }
}
