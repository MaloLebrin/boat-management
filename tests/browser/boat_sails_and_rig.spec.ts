import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatRig from '#models/boat_rig'
import BoatSail from '#models/boat_sail'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { mainButton, mainRow, openBoatTab, submitDialog } from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Voiles et gréement', (group) => {
  group.each.setup(() => truncateDb())
  // Supprimer une voile vide son dossier de médias sur Cloudinary.
  group.each.setup(() => {
    swapFakeCloudinary()
    return () => restoreCloudinary()
  })

  test('ajouter, modifier puis supprimer une voile', async ({ browserContext, visit, assert }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { propulsionType: 'sailboat' })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Add sail').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Type', { exact: true }).selectOption('genoa')
    await dialog.getByLabel('Area (m²)').fill('32.5')
    await dialog.getByLabel('Material').selectOption('dacron')
    await submitDialog(page, 'Add sail')
    await openBoatTab(page, boat.id, 'equipment')

    const row = mainRow(page, 'Genoa')
    await row.waitFor()
    const sail = await BoatSail.findByOrFail('boatId', boat.id)
    assert.equal(sail.sailType, 'genoa')
    assert.equal(Number(sail.areaM2), 32.5)
    assert.equal(sail.material, 'dacron')

    await row.getByRole('link', { name: 'Edit' }).click()
    await page.waitForURL(`**/sails/${sail.id}/edit`)
    await page.getByLabel('Area (m²)').fill('30')
    await page.getByLabel('Status', { exact: true }).selectOption('in_maintenance')
    await mainButton(page, 'Save').click()
    await page.waitForURL((url) => !url.pathname.endsWith('/edit'))
    await openBoatTab(page, boat.id, 'equipment')
    await row.filter({ hasText: 'In maintenance' }).waitFor()
    await sail.refresh()
    assert.equal(Number(sail.areaM2), 30)
    assert.equal(sail.status, 'in_maintenance')
    assert.equal(sail.sailType, 'genoa')

    await openBoatTab(page, boat.id, 'equipment')
    await row.getByRole('button', { name: 'Delete' }).click()
    await row.waitFor({ state: 'detached' })
    assert.isNull(await BoatSail.find(sail.id))
  })

  test('déclarer le gréement puis le modifier depuis sa fiche', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { propulsionType: 'sailboat' })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('main').getByRole('link', { name: 'Add rig' }).click()
    await page.waitForURL('**/rig/edit')
    await page.getByLabel('Rig type').selectOption('ketch')
    await page.getByLabel('Mast count').fill('2')
    await page.getByLabel('Spreaders').fill('1')
    await mainButton(page, 'Save').click()
    await page.waitForURL((url) => !url.pathname.endsWith('/edit'))

    const rig = await BoatRig.findByOrFail('boatId', boat.id)
    assert.equal(rig.rigType, 'ketch')
    assert.equal(rig.mastCount, 2)

    await page.goto(`/boats/${boat.id}/rig`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('heading', { level: 1, name: 'Ketch' }).waitFor()
    await page.getByRole('main').getByRole('link', { name: 'Edit', exact: true }).click()
    await page.waitForURL('**/rig/edit')
    await page.getByLabel('Spreaders').fill('3')
    await mainButton(page, 'Save').click()
    await page.waitForURL((url) => !url.pathname.endsWith('/edit'))

    await rig.refresh()
    assert.equal(rig.spreaders, 3)
    assert.equal(rig.rigType, 'ketch')
    assert.lengthOf(await BoatRig.query().where('boatId', boat.id), 1)
  })
})
