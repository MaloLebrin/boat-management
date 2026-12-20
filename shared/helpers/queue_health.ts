/**
 * Santé de la queue (#1159) : les règles de classement de l'écran
 * `/admin/jobs`, sans accès à la base, pour être testées seules.
 *
 * Toutes les dates sont des millisecondes depuis l'epoch : c'est ce que
 * `@boringnode/queue` stocke dans `queue_jobs` (`acquired_at`, `finished_at`) et,
 * depuis la 0.8 (#1165), dans `queue_schedules` (`next_run_at`, `last_run_at`).
 */

/**
 * `queue_jobs.score` = `priorité × 1e13 + horodatage de mise en file` (ms) :
 * le reste de la division par ce multiplicateur rend l'horodatage. Constante
 * interne de `@boringnode/queue` (`PRIORITY_SCORE_MULTIPLIER`), non exportée.
 */
export const QUEUE_PRIORITY_SCORE_MULTIPLIER = 1e13

const MINUTE_MS = 60_000

/** Mise en file d'un job, d'après son `score`. */
export function enqueuedAtFromScore(score: number): number {
  return score % QUEUE_PRIORITY_SCORE_MULTIPLIER
}

/**
 * Une tâche planifiée active dont le passage est dépassé de plus de
 * `lateMinutes` : c'est un worker qui réclame les tâches dues
 * (`claimDueSchedule`), donc aucun ne tourne. Une tâche en pause n'est
 * jamais en retard.
 */
export function isScheduleLate(
  schedule: { paused: boolean; nextRunAt: number | null },
  now: number,
  lateMinutes: number
): boolean {
  if (schedule.paused || schedule.nextRunAt === null) return false
  return now - schedule.nextRunAt > lateMinutes * MINUTE_MS
}

/** Le plus ancien job en attente d'une file attend depuis plus de `lateMinutes`. */
export function isQueueBacklogged(
  oldestPendingAt: number | null,
  now: number,
  lateMinutes: number
): boolean {
  if (oldestPendingAt === null) return false
  return now - oldestPendingAt > lateMinutes * MINUTE_MS
}

/** Seuil sous lequel un job `active` est bloqué : pris en charge avant cet instant. */
export function stalledBefore(now: number, lateMinutes: number): number {
  return now - lateMinutes * MINUTE_MS
}

/** Message d'erreur ramené à une ligne et à `maxLength` caractères. */
export function errorExcerpt(error: string | null, maxLength: number): string | null {
  if (error === null) return null
  const flat = error.replaceAll(/\s+/g, ' ').trim()
  if (flat === '') return null
  return flat.length > maxLength ? `${flat.slice(0, maxLength - 1)}…` : flat
}
