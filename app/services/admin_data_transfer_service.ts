import {
  ADMIN_DATA_TRANSFERS_PER_PAGE,
  ADMIN_DATA_TRANSFERS_STALLED_MINUTES,
} from '#shared/constants/admin'
import { CSV_IMPORT_FAILED_RETENTION_DAYS } from '#shared/constants/csv_import'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import {
  clampInt,
  escapeLike,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import {
  ADMIN_DATA_TRANSFER_KINDS,
  ADMIN_DATA_TRANSFER_STATES,
  type AdminDataTransferCounts,
  type AdminDataTransferFilters,
  type AdminDataTransferKind,
  type AdminDataTransferListRow,
  type AdminDataTransferPage,
  type AdminDataTransferState,
  type AdminDataTransfersSummary,
} from '#shared/types/admin'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

/** File et champ du payload qui portent l'identifiant du traitement. */
const JOB_REFERENCES: Record<AdminDataTransferKind, { queue: string; field: string }> = {
  import: { queue: 'imports', field: 'pendingImportId' },
  export: { queue: 'exports', field: 'exportId' },
}

/** Un job encore présent partira, ou repartira, sans relance. */
function liveJobSql(kind: AdminDataTransferKind, idSql: string): string {
  const { queue, field } = JOB_REFERENCES[kind]
  return `exists (
    select 1 from queue_jobs j
    where j.queue = '${queue}'
      and j.status in ('pending', 'delayed', 'active')
      and j.data::jsonb #>> '{payload,${field}}' = ${idSql}::text
  )`
}

/**
 * Une ligne par traitement, mêmes colonnes pour les deux natures. Rien du
 * contenu n'est lu : ni `rows` (seulement leur nombre), ni `content`, ni
 * `params`, ni `error`.
 */
const SOURCES: Record<AdminDataTransferKind, string> = {
  import: `
    select p.id, p.type, o.id as organization_id, o.name as organization_name,
      u.id as user_id, u.email as user_email,
      jsonb_array_length(p.rows) as row_count,
      p.created_at, p.queued_at, p.failed_at,
      p.failed_at + make_interval(days => ${CSV_IMPORT_FAILED_RETENTION_DAYS}) as kept_until,
      p.failure_reason,
      case
        when p.status = 'failed' then 'failed'
        when p.status = 'awaiting_confirmation' then 'awaitingConfirmation'
        when p.queued_at < :stalledBefore then 'stalled'
        else 'queued'
      end as state,
      ${liveJobSql('import', 'p.id')} as live_job
    from pending_imports p
    join users u on u.id = p.user_id
    left join boats b on b.id = p.boat_id
    left join organizations o
      on o.id = coalesce(p.organization_id, b.organization_id, u.organization_id)
    where o.slug is distinct from :demoSlug`,
  export: `
    select e.id, e.type, o.id as organization_id, o.name as organization_name,
      u.id as user_id, u.email as user_email,
      e.row_count,
      e.created_at, e.updated_at as queued_at,
      case when e.status = 'failed' then e.updated_at end as failed_at,
      e.expires_at as kept_until,
      null as failure_reason,
      case
        when e.expires_at <= :now then 'expired'
        when e.status in ('ready', 'failed') then e.status
        when e.updated_at < :stalledBefore then 'stalled'
        else 'queued'
      end as state,
      ${liveJobSql('export', 'e.id')} as live_job
    from data_exports e
    join organizations o on o.id = e.organization_id
    left join users u on u.id = e.user_id
    where o.slug <> :demoSlug`,
}

/** Mis en file avant cet instant et toujours pas traité : bloqué. */
export function dataTransferStalledBefore(now: DateTime): DateTime {
  return now.minus({ minutes: ADMIN_DATA_TRANSFERS_STALLED_MINUTES })
}

/**
 * Imports CSV et exports en arrière-plan au back-office plateforme (#1365) :
 * métadonnées seulement, toutes organisations confondues, démo exclue. La
 * relance vit dans `AdminDataTransferRetryService`.
 *
 * `data_exports` porte les exports flotte et comptables. Les exports RGPD
 * partent dans la réponse HTTP : rien en base, donc rien ici.
 */
export default class AdminDataTransferService {
  normalizeFilters(qs: Record<string, unknown>): AdminDataTransferFilters {
    const kind = normalizeEnum(qs.kind, ADMIN_DATA_TRANSFER_KINDS, 'import' as const)
    return {
      kind,
      // Un état que cette nature ne connaît pas vaudrait une liste vide.
      state: normalizeEnum(qs.state, ADMIN_DATA_TRANSFER_STATES[kind], '' as const),
      q: (toTrimmedStringOrUndefined(qs.q) ?? '').slice(0, 100),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  /**
   * Les plus récents d'abord. Une page au-delà de la dernière rend la
   * dernière : `meta.currentPage` dit la page réellement servie.
   */
  async search(
    filters: AdminDataTransferFilters,
    now: DateTime = DateTime.now()
  ): Promise<AdminDataTransferPage> {
    const perPage = ADMIN_DATA_TRANSFERS_PER_PAGE
    const bindings = { ...this.#bindings(now), state: filters.state, q: '' }
    const conditions: string[] = []
    if (filters.state) conditions.push('t.state = :state')
    if (filters.q) {
      bindings.q = `%${escapeLike(filters.q)}%`
      conditions.push('(t.organization_name ilike :q or t.user_email ilike :q)')
    }
    const from = `from (${SOURCES[filters.kind]}) t ${
      conditions.length > 0 ? `where ${conditions.join(' and ')}` : ''
    }`

    const counted = await db.rawQuery<{ rows: { total: number }[] }>(
      `select count(*)::int as total ${from}`,
      bindings
    )
    const total = counted.rows[0].total
    const lastPage = Math.max(1, Math.ceil(total / perPage))
    const currentPage = Math.min(filters.page, lastPage)

    const listed = await db.rawQuery<{ rows: AdminDataTransferListRow[] }>(
      `select t.* ${from} order by t.created_at desc, t.id desc limit :limit offset :offset`,
      { ...bindings, limit: perPage, offset: (currentPage - 1) * perPage }
    )
    return { records: listed.rows, meta: { total, perPage, currentPage, lastPage } }
  }

  /** Échecs et blocages des deux natures (tête d'écran et tuile du tableau de bord). */
  async summary(now: DateTime = DateTime.now()): Promise<AdminDataTransfersSummary> {
    const [imports, exports] = await Promise.all([
      this.#counts('import', now),
      this.#counts('export', now),
    ])
    return { import: imports, export: exports }
  }

  /** Un job de ce traitement attend-il ou tourne-t-il encore ? */
  async hasLiveJob(
    kind: AdminDataTransferKind,
    id: number,
    client: Pick<QueryClientContract, 'rawQuery'>
  ): Promise<boolean> {
    const result = await client.rawQuery<{ rows: { live: boolean }[] }>(
      `select ${liveJobSql(kind, 'cast(:id as integer)')} as live`,
      { id }
    )
    return result.rows[0].live
  }

  async #counts(kind: AdminDataTransferKind, now: DateTime): Promise<AdminDataTransferCounts> {
    const result = await db.rawQuery<{ rows: { state: AdminDataTransferState; total: number }[] }>(
      `select t.state, count(*)::int as total from (${SOURCES[kind]}) t
       where t.state in ('failed', 'stalled') group by t.state`,
      this.#bindings(now)
    )
    const totals = new Map(result.rows.map((row) => [row.state, row.total]))
    return { failed: totals.get('failed') ?? 0, stalled: totals.get('stalled') ?? 0 }
  }

  #bindings(now: DateTime) {
    return {
      now: now.toJSDate(),
      stalledBefore: dataTransferStalledBefore(now).toJSDate(),
      demoSlug: DEMO_ORG_SLUG,
    }
  }
}
