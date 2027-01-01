import { DateTime } from 'luxon'
import { APP_TIME_ZONE } from '#shared/constants/time_zone'

/**
 * Jour civil (`YYYY-MM-DD`) d'un instant, à Paris.
 *
 * Le process tourne déjà à l'heure de Paris (`start/time_zone.ts`, #1356), donc
 * `DateTime.now().toISODate()` rend le même jour. La conversion reste utile pour
 * un instant porté dans un autre fuseau : un `DateTime` en UTC rendrait la veille
 * entre minuit et 1 h ou 2 h, heure de Paris.
 */
export function parisDay(instant: DateTime = DateTime.now()): string {
  return instant.setZone(APP_TIME_ZONE).toISODate()!
}

/**
 * Date comptable d'un document, en SQL : sa date d'émission, sinon le jour de sa
 * création à Paris (#1369).
 *
 * La session PostgreSQL est en UTC : lire l'année ou le mois de `created_at`
 * (horodatage) sans conversion le range dans la période précédente entre minuit
 * et 1 h ou 2 h, heure de Paris. `issued_at` est une `date` : elle passe telle
 * quelle. Le fuseau est écrit dans l'expression, et non lié en paramètre, pour
 * que PostgreSQL reconnaisse la même expression dans `SELECT` et `GROUP BY`.
 */
export const DOCUMENT_COST_DATE_SQL = `COALESCE(issued_at, (created_at AT TIME ZONE '${APP_TIME_ZONE}')::date)`
