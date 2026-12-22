import { readFileSync } from 'node:fs'
import { test } from '@japa/runner'
import { BOAT_MAINTENANCE_VALIDATION_ERROR_CODES } from '#shared/types/maintenance'

function maintenanceFlash(locale: string): Record<string, unknown> {
  const flash = JSON.parse(readFileSync(`resources/lang/${locale}/flash.json`, 'utf8')) as {
    maintenance: Record<string, unknown>
  }
  return flash.maintenance
}

/**
 * `BoatMaintenancesController` flashe `flash.maintenance.<errorCode>` : un code
 * sans clé affichait la clé brute à l'utilisateur (#1187). Le typage de
 * `BoatMaintenanceValidationError.errorCode` force chaque code levé à figurer
 * dans `BOAT_MAINTENANCE_VALIDATION_ERROR_CODES`.
 */
test.group('flash.maintenance — codes de BoatMaintenanceValidationError', () => {
  for (const locale of ['en', 'fr']) {
    test(`chaque errorCode a sa clé en ${locale}`, ({ assert }) => {
      const maintenance = maintenanceFlash(locale)
      const missing = BOAT_MAINTENANCE_VALIDATION_ERROR_CODES.filter(
        (code) => typeof maintenance[code] !== 'string' || maintenance[code] === ''
      )
      assert.deepEqual(missing, [], `flash.maintenance.* manquant(s) en ${locale}`)
    })
  }
})
