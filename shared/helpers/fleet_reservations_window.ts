import {
  FLEET_RESERVATIONS_OLDER_STEP_MONTHS,
  FLEET_RESERVATIONS_WINDOW_MONTHS,
} from '../constants/fleet_reservations.js'

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/

function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Premier jour du mois, `months` mois avant `date` (calcul en UTC). */
function firstOfMonthBefore(date: Date, months: number): string {
  return toIsoDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - months, 1)))
}

/** Borne par défaut de la fenêtre (#1069) : `YYYY-MM-01`, six mois en arrière. */
export function defaultFleetReservationsSince(now: Date = new Date()): string {
  return firstOfMonthBefore(now, FLEET_RESERVATIONS_WINDOW_MONTHS)
}

/** Borne du clic « Afficher plus ancien » : recule d'un pas depuis `since`. */
export function olderFleetReservationsSince(since: string): string {
  const parsed = parseFleetReservationsSince(since)
  const from = parsed ? new Date(`${parsed}T00:00:00Z`) : new Date()
  return firstOfMonthBefore(from, FLEET_RESERVATIONS_OLDER_STEP_MONTHS)
}

/**
 * Lit le paramètre `since` de l'URL : un `YYYY-MM-DD` réel, sinon `null`
 * (l'appelant retombe alors sur la fenêtre par défaut, comme pour un filtre
 * bricolé dans l'URL).
 */
export function parseFleetReservationsSince(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const match = ISO_DAY.exec(raw)
  if (!match) return null
  const date = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || toIsoDay(date) !== raw) return null
  return raw
}
