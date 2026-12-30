import { DateTime } from 'luxon'

/**
 * Jour civil (`YYYY-MM-DD`) d'un instant, à Paris.
 *
 * Les serveurs tournent en UTC : `DateTime.now().toISODate()` y rend la veille
 * entre minuit et 1 h ou 2 h, heure de Paris. Même fuseau que les jobs planifiés.
 */
export function parisDay(instant: DateTime = DateTime.now()): string {
  return instant.setZone('Europe/Paris').toISODate()!
}
