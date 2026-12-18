import {
  ADMIN_JOBS_ERROR_EXCERPT_LENGTH,
  ADMIN_JOBS_FAILED_PER_PAGE,
  ADMIN_JOBS_LATE_MINUTES,
  ADMIN_JOBS_RECENT_FAILURE_HOURS,
  ADMIN_JOBS_STALLED_LIMIT,
} from '#shared/constants/admin'
import {
  QUEUE_PRIORITY_SCORE_MULTIPLIER,
  errorExcerpt,
  isQueueBacklogged,
  isScheduleLate,
  stalledBefore,
} from '#shared/helpers/queue_health'
import { clampInt, toIntegerOrUndefined, toTrimmedStringOrUndefined } from '#shared/helpers/query'
import type {
  AdminFailedJob,
  AdminFailedJobFacets,
  AdminFailedJobFilters,
  AdminFailedJobsPaginated,
  AdminJobQueue,
  AdminJobSchedule,
  AdminJobsSummary,
  AdminStalledJob,
} from '#shared/types/admin'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

const JOBS_TABLE = 'queue_jobs'
const SCHEDULES_TABLE = 'queue_schedules'

/**
 * Nom et tentatives du job, lus dans la colonne `data` (JSON en `text`) sans
 * jamais en sortir le `payload` : il peut porter un destinataire et le corps
 * d'un e-mail.
 */
const JOB_NAME_SQL = `(data::jsonb ->> 'name')`
const jobNameAs = () => db.raw(`${JOB_NAME_SQL} as job_name`)
const attemptsAs = () => db.raw(`coalesce((data::jsonb ->> 'attempts')::int, 0) as attempts`)

/** Statuts d'un job encore dans `queue_jobs` qu'affiche le tableau des files. */
type CountedStatus = 'pending' | 'delayed' | 'active' | 'failed'
const COUNTED_STATUSES: CountedStatus[] = ['pending', 'delayed', 'active', 'failed']

/** `bigint` PostgreSQL : rendu en chaîne par le driver `pg`. */
type PgBigint = string | number

interface ScheduleDbRow {
  id: string
  name: string
  status: string
  cron_expression: string | null
  every_ms: PgBigint | null
  timezone: string
  run_count: number
  last_run_at: Date | null
  next_run_at: Date | null
}

interface QueueCountRow {
  queue: string
  status: CountedStatus
  total: PgBigint
}

interface OldestPendingRow {
  queue: string
  enqueued_at: PgBigint | null
}

interface JobDbRow {
  id: string
  queue: string
  job_name: string | null
  attempts: number
  acquired_at: PgBigint | null
  finished_at: PgBigint | null
  error: string | null
}

interface NameCountRow {
  job_name: string | null
  total: PgBigint
}

function toNumber(value: PgBigint | null): number | null {
  return value === null ? null : Number(value)
}

function msToIso(value: PgBigint | null): string | null {
  const ms = toNumber(value)
  return ms === null ? null : (DateTime.fromMillis(ms).toISO() ?? null)
}

function dateToIso(value: Date | null): string | null {
  return value ? (DateTime.fromJSDate(value).toISO() ?? null) : null
}

/**
 * Écran Santé des jobs du back-office plateforme (#1159), en lecture seule.
 *
 * Lit directement les tables de `@boringnode/queue` (`queue_jobs`,
 * `queue_schedules`) : l'API de la librairie ne sait ni lister les jobs par
 * statut, ni compter une file autrement qu'en attente. Les jobs aboutis sont
 * supprimés dès la fin ; les échecs définitifs sont gardés
 * `QUEUE_FAILED_JOB_RETENTION_DAYS` (`config/queue.ts`).
 */
export default class AdminJobService {
  normalizeFilters(qs: Record<string, unknown>): AdminFailedJobFilters {
    return {
      queue: (toTrimmedStringOrUndefined(qs.queue) ?? '').slice(0, 255),
      job: (toTrimmedStringOrUndefined(qs.job) ?? '').slice(0, 255),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  /** Tâches planifiées, dans l'ordre de leur identifiant. Les annulées n'en font plus partie. */
  async schedules(now: DateTime = DateTime.now()): Promise<AdminJobSchedule[]> {
    const [rows, failures] = await Promise.all([
      db
        .from(SCHEDULES_TABLE)
        .select(
          'id',
          'name',
          'status',
          'cron_expression',
          'every_ms',
          'timezone',
          'run_count',
          'last_run_at',
          'next_run_at'
        )
        .whereNot('status', 'cancelled')
        .orderBy('id', 'asc') as Promise<ScheduleDbRow[]>,
      this.#recentFailuresByName(now),
    ])

    return rows.map((row) => {
      const paused = row.status !== 'active'
      return {
        id: row.id,
        jobName: row.name,
        cronExpression: row.cron_expression,
        everyMs: toNumber(row.every_ms),
        timezone: row.timezone,
        paused,
        runCount: Number(row.run_count),
        lastRunAt: dateToIso(row.last_run_at),
        nextRunAt: dateToIso(row.next_run_at),
        late: isScheduleLate(
          { paused, nextRunAt: row.next_run_at?.getTime() ?? null },
          now.toMillis(),
          ADMIN_JOBS_LATE_MINUTES
        ),
        recentFailures: failures.get(row.name) ?? 0,
      }
    })
  }

  /** Une ligne par file qui contient au moins un job, dans l'ordre alphabétique. */
  async queues(now: DateTime = DateTime.now()): Promise<AdminJobQueue[]> {
    const [counts, oldest] = await Promise.all([
      db
        .from(JOBS_TABLE)
        .select('queue', 'status')
        .count('* as total')
        .whereIn('status', COUNTED_STATUSES)
        .groupBy('queue', 'status') as Promise<QueueCountRow[]>,
      db
        .from(JOBS_TABLE)
        .select('queue')
        .select(db.raw('min(score % ?) as enqueued_at', [QUEUE_PRIORITY_SCORE_MULTIPLIER]))
        .where('status', 'pending')
        .groupBy('queue') as Promise<OldestPendingRow[]>,
    ])

    const queues = new Map<string, AdminJobQueue>()
    const queueOf = (name: string): AdminJobQueue => {
      let queue = queues.get(name)
      if (!queue) {
        queue = {
          name,
          pending: 0,
          delayed: 0,
          active: 0,
          failed: 0,
          oldestPendingAt: null,
          backlogged: false,
        }
        queues.set(name, queue)
      }
      return queue
    }

    for (const row of counts) queueOf(row.queue)[row.status] = Number(row.total)
    for (const row of oldest) {
      const enqueuedAt = toNumber(row.enqueued_at)
      const queue = queueOf(row.queue)
      queue.oldestPendingAt = msToIso(enqueuedAt)
      queue.backlogged = isQueueBacklogged(enqueuedAt, now.toMillis(), ADMIN_JOBS_LATE_MINUTES)
    }

    return [...queues.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  /** Jobs pris en charge depuis plus de `ADMIN_JOBS_LATE_MINUTES`, les plus anciens d'abord. */
  async stalled(now: DateTime = DateTime.now()): Promise<AdminStalledJob[]> {
    const rows: JobDbRow[] = await this.#jobRows()
      .where('status', 'active')
      .where('acquired_at', '<', stalledBefore(now.toMillis(), ADMIN_JOBS_LATE_MINUTES))
      .orderBy('acquired_at', 'asc')
      .limit(ADMIN_JOBS_STALLED_LIMIT)

    return rows.map((row) => ({
      id: row.id,
      queue: row.queue,
      jobName: row.job_name ?? '',
      attempts: Number(row.attempts),
      acquiredAt: msToIso(row.acquired_at) ?? '',
    }))
  }

  /** Jobs en échec définitif, les plus récents d'abord. */
  async failed(filters: AdminFailedJobFilters): Promise<AdminFailedJobsPaginated> {
    const query = this.#jobRows().where('status', 'failed')
    if (filters.queue) query.where('queue', filters.queue)
    if (filters.job) query.whereRaw(`${JOB_NAME_SQL} = ?`, [filters.job])
    query.orderBy('finished_at', 'desc').orderBy('id', 'asc')

    const paginator = await query.paginate(filters.page, ADMIN_JOBS_FAILED_PER_PAGE)
    const rows = paginator.all() as JobDbRow[]
    return {
      data: rows.map(
        (row): AdminFailedJob => ({
          id: row.id,
          queue: row.queue,
          jobName: row.job_name ?? '',
          attempts: Number(row.attempts),
          failedAt: msToIso(row.finished_at),
          error: errorExcerpt(row.error, ADMIN_JOBS_ERROR_EXCERPT_LENGTH),
        })
      ),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  /** Files et noms de jobs présents parmi les échecs, pour les filtres. */
  async facets(): Promise<AdminFailedJobFacets> {
    const [queueRows, nameRows] = await Promise.all([
      db
        .from(JOBS_TABLE)
        .distinct('queue')
        .where('status', 'failed')
        .orderBy('queue', 'asc') as Promise<{ queue: string }[]>,
      db
        .from(JOBS_TABLE)
        .select(jobNameAs())
        .where('status', 'failed')
        .groupByRaw(JOB_NAME_SQL)
        .orderByRaw(`${JOB_NAME_SQL} asc`) as Promise<{ job_name: string | null }[]>,
    ])
    return {
      queues: queueRows.map((row) => row.queue),
      jobNames: nameRows.flatMap((row) => (row.job_name ? [row.job_name] : [])),
    }
  }

  /** Tuile du tableau de bord `/admin`. */
  async summary(now: DateTime = DateTime.now()): Promise<AdminJobsSummary> {
    const [failures, schedules] = await Promise.all([
      this.#recentFailuresByName(now),
      this.schedules(now),
    ])
    let recentFailures = 0
    for (const count of failures.values()) recentFailures += count
    return {
      recentFailures,
      lateSchedules: schedules.filter((schedule) => schedule.late).length,
    }
  }

  /** Colonnes lues pour un job : jamais `data` entier, donc jamais le payload. */
  #jobRows() {
    return db
      .from(JOBS_TABLE)
      .select('id', 'queue', 'acquired_at', 'finished_at', 'error', jobNameAs(), attemptsAs())
  }

  /** Échecs des `ADMIN_JOBS_RECENT_FAILURE_HOURS` dernières heures, par nom de job. */
  async #recentFailuresByName(now: DateTime): Promise<Map<string, number>> {
    const since = now.minus({ hours: ADMIN_JOBS_RECENT_FAILURE_HOURS }).toMillis()
    const rows: NameCountRow[] = await db
      .from(JOBS_TABLE)
      .select(jobNameAs())
      .count('* as total')
      .where('status', 'failed')
      .where('finished_at', '>=', since)
      .groupByRaw(JOB_NAME_SQL)
    const failures = new Map<string, number>()
    for (const row of rows) failures.set(row.job_name ?? '', Number(row.total))
    return failures
  }
}
