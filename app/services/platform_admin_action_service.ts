import { ADMIN_ACTIONS_PER_PAGE } from '#shared/constants/admin'
import { clampInt, isPgIntegerId, normalizeEnum, toIntegerOrUndefined } from '#shared/helpers/query'
import {
  PLATFORM_ADMIN_ACTIONS,
  type AdminActionFilterOption,
  type AdminActionFilters,
  type PlatformAdminActionInput,
  type PlatformAdminActionMetadata,
  type PlatformAdminActionPage,
  type PlatformAdminActionRecord,
  type PlatformAdminActionType,
  type PlatformAdminActor,
  type PlatformAdminTargetType,
} from '#shared/types/admin'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

/** Ligne brute de la liste, telle que PostgreSQL la rend. */
interface ActionListRow {
  id: number
  action: PlatformAdminActionType
  target_type: PlatformAdminTargetType
  target_id: string
  admin_user_id: number
  admin_email: string | null
  organization_id: number | null
  organization_name: string | null
  metadata: PlatformAdminActionMetadata | string
  ip_address: string | null
  created_at: Date
}

interface OptionRow {
  id: number
  label: string | null
}

/**
 * Journal des actions des admins plateforme (#1127).
 *
 * **Toute écriture du back-office passe par `record()`**, dans la transaction
 * de l'écriture elle-même : un changement sans trace n'est jamais validé. Ce
 * journal n'a rien à voir avec `audit_logs`, que les clients lisent : il ne
 * sort que par `/admin/actions`, jamais par une prop partagée.
 */
export default class PlatformAdminActionService {
  async record(
    actor: PlatformAdminActor,
    input: PlatformAdminActionInput,
    client?: TransactionClientContract
  ): Promise<void> {
    const query = client ? client.insertQuery() : db.insertQuery()
    await query.table('platform_admin_actions').insert({
      admin_user_id: actor.userId,
      action: input.action,
      target_type: input.targetType,
      target_id: input.targetId,
      organization_id: input.organizationId,
      metadata: JSON.stringify(input.metadata),
      ip_address: actor.ipAddress,
      created_at: DateTime.now().toJSDate(),
    })
  }

  normalizeFilters(qs: Record<string, unknown>): AdminActionFilters {
    return {
      admin: this.#positiveId(qs.admin),
      action: normalizeEnum(qs.action, PLATFORM_ADMIN_ACTIONS, '' as const),
      organization: this.#positiveId(qs.organization),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  /**
   * Les plus récentes d'abord. Une page au-delà de la dernière rend la
   * dernière : `meta.currentPage` dit la page réellement servie.
   */
  async search(filters: AdminActionFilters): Promise<PlatformAdminActionPage> {
    let paginator = await this.#query(filters).paginate(filters.page, ADMIN_ACTIONS_PER_PAGE)
    if (paginator.total > 0 && filters.page > paginator.lastPage) {
      paginator = await this.#query(filters).paginate(paginator.lastPage, ADMIN_ACTIONS_PER_PAGE)
    }
    const rows = paginator.all() as ActionListRow[]
    const targetEmails = await this.#targetUserEmails(rows)

    return {
      records: rows.map((row) => this.#toRecord(row, targetEmails)),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  /** Admins présents au journal, révoqués compris : ce sont eux qu'on filtre. */
  async adminOptions(): Promise<AdminActionFilterOption[]> {
    const rows: OptionRow[] = await db
      .from('platform_admin_actions as a')
      .leftJoin('users as u', 'u.id', 'a.admin_user_id')
      .distinct('a.admin_user_id as id', 'u.email as label')
      .orderBy('label', 'asc')
    return rows.map((row) => ({ id: row.id, label: row.label ?? `#${row.id}` }))
  }

  /** Organisations présentes au journal, supprimées comprises. */
  async organizationOptions(): Promise<AdminActionFilterOption[]> {
    const rows: OptionRow[] = await db
      .from('platform_admin_actions as a')
      .leftJoin('organizations as o', 'o.id', 'a.organization_id')
      .whereNotNull('a.organization_id')
      .distinct('a.organization_id as id', 'o.name as label')
      .orderBy('label', 'asc')
    return rows.map((row) => ({ id: row.id, label: row.label ?? `#${row.id}` }))
  }

  #query(filters: AdminActionFilters) {
    const query = db
      .from('platform_admin_actions as a')
      .leftJoin('users as u', 'u.id', 'a.admin_user_id')
      .leftJoin('organizations as o', 'o.id', 'a.organization_id')
      .select(
        'a.id',
        'a.action',
        'a.target_type',
        'a.target_id',
        'a.admin_user_id',
        'a.organization_id',
        'a.metadata',
        'a.ip_address',
        'a.created_at'
      )
      .select('u.email as admin_email', 'o.name as organization_name')

    if (filters.admin !== null) query.where('a.admin_user_id', filters.admin)
    if (filters.action) query.where('a.action', filters.action)
    if (filters.organization !== null) query.where('a.organization_id', filters.organization)

    return query.orderBy('a.created_at', 'desc').orderBy('a.id', 'desc')
  }

  #positiveId(value: unknown): number | null {
    const id = toIntegerOrUndefined(value)
    return id !== undefined && id > 0 ? id : null
  }

  /**
   * E-mail actuel des comptes cibles de la page (#1135), en une requête sur la
   * clé primaire. Une jointure sur `target_id` (texte) devrait caster
   * `users.id` et parcourrait toute la table à chaque page.
   */
  async #targetUserEmails(rows: ActionListRow[]): Promise<Map<string, string>> {
    const ids = [
      ...new Set(
        rows
          .filter((row) => row.target_type === 'user')
          .map((row) => Number(row.target_id))
          .filter(isPgIntegerId)
      ),
    ]
    const emails = new Map<string, string>()
    if (ids.length === 0) return emails
    const users: Array<{ id: number; email: string }> = await db
      .from('users')
      .whereIn('id', ids)
      .select('id', 'email')
    for (const user of users) emails.set(String(user.id), user.email)
    return emails
  }

  #toRecord(row: ActionListRow, targetEmails: Map<string, string>): PlatformAdminActionRecord {
    return {
      id: row.id,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      adminUserId: row.admin_user_id,
      adminEmail: row.admin_email,
      organizationId: row.organization_id,
      organizationName: row.organization_name,
      targetUserEmail:
        row.target_type === 'user' ? (targetEmails.get(row.target_id) ?? null) : null,
      metadata:
        typeof row.metadata === 'string'
          ? (JSON.parse(row.metadata) as PlatformAdminActionMetadata)
          : row.metadata,
      ipAddress: row.ip_address,
      createdAt: DateTime.fromJSDate(row.created_at).toISO() ?? '',
    }
  }
}
