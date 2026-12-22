import { expect, test } from 'vitest'
import en from '../../resources/lang/en/boats.json'
import fr from '../../resources/lang/fr/boats.json'

/**
 * `manufacturedAt` d'un moteur désigne son installation à bord, pas sa
 * fabrication (#1247) : les quatre libellés le disent, dans les deux locales.
 */
test.each([
  ['en', en],
  ['fr', fr],
] as const)('la date d’un moteur est une date d’installation — %s', (_locale, boats) => {
  expect(boats.engines.fields.manufacturedAt).toMatch(/install/i)
  expect(boats.engines.mfg).toMatch(/install/i)
  expect(boats.engineShow.installedIn).toMatch(/install/i)
  expect(boats.engineShow.specs.installYear).toMatch(/install/i)
})

test('la date des voiles et du gréement reste une date de fabrication', () => {
  expect(en.sails.mfg).toBe('Mfg.')
  expect(en.rig.fields.manufacturedAt).toBe('Manufacturing date')
  expect(fr.sails.mfg).toBe('Fabriqué le')
  expect(fr.rig.fields.manufacturedAt).toBe('Date de fabrication')
})
