import { DateTime } from 'luxon'

/**
 * Normalises a datetime input to a UTC Luxon DateTime, so the result does not
 * depend on the process's local timezone (Paris, see `start/time_zone.ts`).
 *
 * Naive datetimes (no offset — e.g. `2024-01-01T10:00` from a `datetime-local`
 * input) are treated as UTC wall-clock:
 *   - `Date` values coming from VineJS are parsed in the process's local zone, so
 *     we recover that wall-clock and re-label it as UTC (`keepLocalTime`);
 *   - naive ISO strings are parsed directly as UTC.
 * A datetime that carries an explicit offset keeps its instant.
 */
export function toDateTime(value: Date | string | DateTime): DateTime {
  if (DateTime.isDateTime(value)) return value
  if (value instanceof Date) {
    return DateTime.fromJSDate(value).setZone('utc', { keepLocalTime: true })
  }
  return DateTime.fromISO(String(value), { zone: 'utc' })
}

/**
 * Converts a naive `datetime-local` submission into the UTC instant the user
 * actually meant.
 *
 * `toDateTime` re-labels the wall-clock as UTC, which is only correct for a
 * browser sitting in UTC. Every other timezone would store (and later display)
 * the value shifted by its offset — see #452. The browser sends its
 * `Date#getTimezoneOffset()` alongside the field, which is already the number of
 * minutes to add to local wall-clock to reach UTC (e.g. `-600` for UTC+10), so
 * the correction is a plain addition.
 *
 * `tzOffsetMinutes` is optional on purpose: older clients, offline replays and
 * API callers that post an absolute datetime simply get the previous behaviour.
 *
 * VineJS hands over a `DateTime` in the process's zone (`start/validator.ts`),
 * built from the naive wall-clock: it must be re-labelled as UTC like a `Date`,
 * otherwise the server's own offset is subtracted on top of the browser's
 * (#1356). A `DateTime` carrying an explicit zone keeps its instant.
 */
export function toUtcFromLocalInput(
  value: Date | string | DateTime,
  tzOffsetMinutes?: number | null
): DateTime {
  const isServerWallClock = DateTime.isDateTime(value) && value.zone.type === 'system'
  const wallClock = isServerWallClock
    ? value.setZone('utc', { keepLocalTime: true })
    : toDateTime(value)
  return wallClock.plus({ minutes: tzOffsetMinutes ?? 0 })
}

/**
 * `YYYY-MM-DD` d'une date de validateur (`DateTime`), de `Date` ou déjà ISO —
 * pour les calculs en nuitées de la marina (#891), qui ne connaissent pas l'heure.
 */
export function toIsoDay(value: DateTime | Date | string): string {
  if (typeof value === 'string') return value.slice(0, 10)
  if (value instanceof Date) return DateTime.fromJSDate(value).toISODate()!
  return value.toISODate()!
}
