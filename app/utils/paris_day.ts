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
