import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatBattery from '#models/boat_battery'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatTank from '#models/boat_tank'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  fieldByLabel,
  mainButton,
  mainRow,
  openBoatTab,
  submitDialog,
} from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Équipements de bord', (group) => {
  group.each.setup(() => truncateDb())
  // Supprimer un équipement vide son dossier de médias sur Cloudinary.
  group.each.setup(() => {
    swapFakeCloudinary()
    return () => restoreCloudinary()
  })

  test('ajouter, modifier puis supprimer un équipement de sécurité', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    // Deux boutons « Add equipment » : la sécurité précède l'équipement générique.
    await mainButton(page, 'Add equipment').first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Type', { exact: true }).selectOption('fire_extinguisher')
    await dialog.getByLabel('Quantity').fill('2')
    await dialog.getByLabel('Expiry date').fill('2045-06-30')
    await dialog.getByLabel('Status', { exact: true }).selectOption('ok')
    await submitDialog(page, 'Save')
    await openBoatTab(page, boat.id, 'equipment')

    const row = mainRow(page, 'Fire extinguisher')
    await row.filter({ hasText: 'Quantity: 2' }).waitFor()
    const item = await BoatSafetyEquipment.findByOrFail('boatId', boat.id)
    assert.equal(item.equipmentType, 'fire_extinguisher')
    assert.equal(item.expiryDate?.toISODate(), '2045-06-30')

    await row.getByRole('button', { name: 'Edit' }).click()
    await dialog.getByLabel('Quantity').fill('3')
    await submitDialog(page, 'Save')
    await openBoatTab(page, boat.id, 'equipment')
    await row.filter({ hasText: 'Quantity: 3' }).waitFor()
    await item.refresh()
    assert.equal(item.quantity, 3)
    assert.equal(item.expiryDate?.toISODate(), '2045-06-30')

    await row.getByRole('button', { name: 'Delete' }).click()
    await row.waitFor({ state: 'detached' })
    assert.isNull(await BoatSafetyEquipment.find(item.id))
  })

  test('ajouter, modifier puis supprimer un équipement générique', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Add equipment').last().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Category').selectOption('anchoring')
    await dialog.getByLabel('Name', { exact: true }).fill('Lewmar windlass')
    await dialog.getByLabel('Quantity').fill('1')
    await submitDialog(page, 'Save')
    await openBoatTab(page, boat.id, 'equipment')

    const row = mainRow(page, 'Lewmar windlass')
    await row.waitFor()
    const item = await BoatGenericEquipment.findByOrFail('boatId', boat.id)
    assert.equal(item.category, 'anchoring')
    assert.equal(item.status, 'ok')

    await row.getByRole('button', { name: 'Edit' }).click()
    await dialog.getByLabel('Status', { exact: true }).selectOption('to_replace')
    await submitDialog(page, 'Save')
    await openBoatTab(page, boat.id, 'equipment')
    await row.filter({ hasText: 'To replace' }).waitFor()
    await item.refresh()
    assert.equal(item.status, 'to_replace')
    assert.equal(item.category, 'anchoring')

    await row.getByRole('button', { name: 'Delete' }).click()
    await row.waitFor({ state: 'detached' })
    assert.isNull(await BoatGenericEquipment.find(item.id))
  })

  test('ajouter une batterie et un réservoir', async ({ browserContext, visit, assert }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipment`)
    await page.waitForLoadState('networkidle')
    const dialog = page.getByRole('dialog')

    await mainButton(page, 'Add a battery').click()
    await fieldByLabel(dialog, 'Name').fill('House bank')
    await dialog.locator('[name="chemistry"]').selectOption('lithium')
    await dialog.locator('[name="capacityAh"]').fill('200')
    await submitDialog(page, 'Add')
    await openBoatTab(page, boat.id, 'equipment')
    await page.getByRole('main').getByText('House bank').first().waitFor()

    await mainButton(page, 'Add a tank').click()
    await fieldByLabel(dialog, 'Name').fill('Port water tank')
    await dialog.locator('[name="type"]').selectOption('freshWater')
    await dialog.locator('[name="capacityL"]').fill('150')
    await submitDialog(page, 'Add')
    await openBoatTab(page, boat.id, 'equipment')
    await page.getByRole('main').getByText('Port water tank').first().waitFor()

    const battery = await BoatBattery.findByOrFail('boatId', boat.id)
    assert.equal(battery.name, 'House bank')
    assert.equal(battery.chemistry, 'lithium')
    assert.equal(Number(battery.capacityAh), 200)
    const tank = await BoatTank.findByOrFail('boatId', boat.id)
    assert.equal(tank.name, 'Port water tank')
    assert.equal(tank.type, 'freshWater')
    assert.equal(Number(tank.capacityL), 150)
  })
})
