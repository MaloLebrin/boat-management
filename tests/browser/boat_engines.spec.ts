import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatEngine from '#models/boat_engine'
import BoatEnginePart from '#models/boat_engine_part'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  acceptNextConfirm,
  gotoHydrated,
  mainButton,
  mainRow,
  openBoatTab,
  submitDialog,
} from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Moteurs et pièces moteur', (group) => {
  group.each.setup(() => truncateDb())
  // Supprimer un moteur ou une pièce vide son dossier de médias sur Cloudinary.
  group.each.setup(() => {
    swapFakeCloudinary()
    return () => restoreCloudinary()
  })

  test('ajouter un moteur depuis la fiche bateau', async ({ browserContext, visit, assert }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Add engine').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Kind', { exact: true }).selectOption('outboard')
    await dialog.getByLabel('Fuel', { exact: true }).selectOption('essence')
    await dialog.getByLabel('Brand', { exact: true }).fill('Selva')
    await dialog.getByLabel('Model', { exact: true }).fill('Marlin 40')
    await dialog.getByLabel('Serial number', { exact: true }).fill('SN-E2E-1')
    await dialog.getByLabel('Power (hp)', { exact: true }).fill('40')
    await submitDialog(page, 'Add engine')
    await openBoatTab(page, boat.id, 'equipment')

    await mainRow(page, 'Selva Marlin 40').waitFor()
    const engine = await BoatEngine.findByOrFail('boatId', boat.id)
    assert.equal(engine.kind, 'outboard')
    assert.equal(engine.fuel, 'essence')
    assert.equal(engine.brand, 'Selva')
    assert.equal(engine.serialNumber, 'SN-E2E-1')
    assert.equal(engine.powerHp, 40)
  })

  test('modifier un moteur depuis sa fiche garde les champs non touchés', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    const engine = await BoatEngineFactory.merge({
      boatId: boat.id,
      kind: 'outboard',
      fuel: 'essence',
      brand: 'Honda',
      model: 'BF20',
      serialNumber: 'OLD-SN',
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/engines/${engine.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('main').getByRole('link', { name: 'Edit', exact: true }).click()
    await page.waitForURL(`**/engines/${engine.id}/edit`)
    await page.getByLabel('Serial number', { exact: true }).fill('NEW-SN')
    await page.getByLabel('Status', { exact: true }).selectOption('in_maintenance')
    await mainButton(page, 'Save').click()

    await page.waitForURL(new RegExp(`/engines/${engine.id}(\\?.*)?$`))
    await page.getByRole('heading', { level: 1, name: /NEW-SN/ }).waitFor()
    await engine.refresh()
    assert.equal(engine.serialNumber, 'NEW-SN')
    assert.equal(engine.status, 'in_maintenance')
    assert.equal(engine.kind, 'outboard')
    assert.equal(engine.fuel, 'essence')
  })

  test('ajouter des heures au compteur, puis supprimer le moteur', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    const engine = await BoatEngineFactory.merge({
      boatId: boat.id,
      brand: 'Yanmar',
      model: '3YM30',
      hours: 1200,
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    const row = mainRow(page, 'Yanmar 3YM30')
    await row.getByRole('button', { name: '+ hours' }).click()
    await page.getByRole('dialog').getByLabel('Number of hours to add').fill('35')
    await submitDialog(page, 'Add')
    await row.filter({ hasText: '1235 h' }).waitFor()
    await engine.refresh()
    assert.equal(engine.hours, 1235)

    await row.getByRole('button', { name: 'Delete' }).click()
    await row.waitFor({ state: 'detached' })
    assert.isNull(await BoatEngine.find(engine.id))
  })

  test('ajouter, corriger puis supprimer une pièce moteur', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()
    const kept = await BoatEnginePartFactory.merge({
      boatEngineId: engine.id,
      designation: 'Alternator belt',
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/engines/${engine.id}`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Parts').click()
    await mainButton(page, 'Add a part').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Designation').fill('Impeller')
    await dialog.getByLabel('Reference').fill('6E0-44352-00')
    await dialog.getByLabel('Stock quantity').fill('3')
    await submitDialog(page, 'Save')

    const row = page.getByRole('row', { name: /Impeller/ })
    await row.waitFor()
    const part = await BoatEnginePart.findByOrFail('designation', 'Impeller')
    assert.equal(part.boatEngineId, engine.id)
    assert.equal(part.reference, '6E0-44352-00')
    assert.equal(part.stock, 3)

    await row.getByRole('button', { name: 'Edit' }).click()
    await dialog.getByLabel('Stock quantity').fill('7')
    await submitDialog(page, 'Save')
    // La correction ouvre la fiche de la pièce ; la liste se relit depuis le moteur.
    await page.waitForURL(`**/parts/${part.id}`)
    await part.refresh()
    assert.equal(part.stock, 7)
    await gotoHydrated(page, `/boats/${boat.id}/engines/${engine.id}?tab=parts`)
    await row.getByRole('cell', { name: '7', exact: true }).waitFor()

    acceptNextConfirm(page)
    await row.getByRole('button', { name: 'Delete' }).click()
    await row.waitFor({ state: 'detached' })
    assert.isNull(await BoatEnginePart.find(part.id))
    assert.isNotNull(await BoatEnginePart.find(kept.id))
  })
})
