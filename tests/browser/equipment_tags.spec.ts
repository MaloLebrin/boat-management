import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatInstrumentSourceFactory } from '#database/factories/boat_instrument_source_factory'
import { BoatRigFactory } from '#database/factories/boat_rig_factory'
import { BoatSailFactory } from '#database/factories/boat_sail_factory'
import BoatInstrumentDevice from '#models/boat_instrument_device'
import Tagging from '#models/tagging'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'

/**
 * Tags des équipements (#1329) dans un vrai navigateur : les formulaires de la
 * fiche bateau, le filtre de l'onglet, et l'appareil, qui n'a pas de formulaire.
 */
test.group('E2E · Equipment tags', (group) => {
  group.each.setup(() => truncateDb())

  test('a battery and a sail are tagged, then the tag filters the Equipment tab', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { name: 'Alizé' })
    const sail = await BoatSailFactory.merge({ boatId: boat.id }).create()
    await BoatRigFactory.merge({ boatId: boat.id }).create()
    await BoatEngineFactory.merge({ boatId: boat.id, brand: 'Yanmar' }).create()
    await browserContext.loginAs(user)

    const sailUrl = `/boats/${boat.id}/sails/${sail.id}`
    const page = await visit(`${sailUrl}/edit`)
    await page.waitForLoadState('networkidle')
    await page.locator('#sail-tags').fill('Hivernage')
    await page.locator('#sail-tags').press('Enter')
    await page.locator('main form button[type="submit"]').click()
    // Chemin exact : l’URL d’édition contient aussi `/boats/:id`, et partir avant
    // la redirection couperait l’enregistrement en vol.
    await page.waitForURL((url) => url.pathname === `/boats/${boat.id}`)
    await page.goto(sailUrl)
    await page.getByTestId('tag-list').getByText('Hivernage').waitFor()

    await page.goto(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    await page.getByTestId('batteries-add').click()
    const form = page.getByTestId('battery-create-form')
    await form.locator('input[name="name"]').fill('Servitude')
    // Le catalogue différé propose le tag créé sur la voile.
    await form.locator('#battery-tags').fill('hiver')
    await page.getByTestId('tag-input-option').filter({ hasText: 'Hivernage' }).click()
    await form.locator('button[type="submit"]').click()
    await page.getByTestId('battery-row').getByTestId('tag-list').waitFor()
    assert.lengthOf(await Tagging.query().whereNotNull('boatBatteryId'), 1)

    await page.getByText('Yanmar').first().waitFor()
    await page.locator('#boat-equipment-tag-filter').selectOption({ label: 'Hivernage' })
    await page.getByText('Yanmar').first().waitFor({ state: 'detached' })
    assert.isTrue(await page.getByTestId('battery-row').isVisible())
    assert.isFalse(await page.getByTestId('tanks-section').isVisible())
  })

  test('a device found by the box is tagged from the Instruments tab', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    const source = await BoatInstrumentSourceFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
    }).create()
    const now = DateTime.now()
    const device = await BoatInstrumentDevice.create({
      sourceId: source.id,
      deviceId: 'dev-1',
      label: 'Volvo EVC',
      bus: 'n2k',
      paths: ['propulsion.port.revolutions'],
      firstSeenAt: now,
      lastSeenAt: now,
    })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=instruments`)
    await page.getByTestId('device-tags-edit').click()
    await page.locator(`#device-tags-${device.id}`).fill('Garantie')
    await page.locator(`#device-tags-${device.id}`).press('Enter')
    await page.getByTestId('device-tags-form').locator('button[type="submit"]').click()

    await page.getByTestId('tag-list').getByText('Garantie').waitFor()
    assert.lengthOf(await Tagging.query().where('boatInstrumentDeviceId', device.id), 1)
  })
})
