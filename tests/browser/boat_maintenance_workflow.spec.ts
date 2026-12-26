import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatEquipmentAction from '#models/boat_equipment_action'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import BoatMaintenanceSheet from '#models/boat_maintenance_sheet'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  acceptNextConfirm,
  gotoHydrated,
  mainButton,
  openBoatTab,
  submitDialog,
} from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Tâches et événements de maintenance', (group) => {
  group.each.setup(() => truncateDb())

  test('créer une tâche, la modifier puis la clôturer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=tasks`)
    await page.waitForLoadState('networkidle')
    // Le premier « Add task » est l'ajout rapide, le second ouvre le formulaire complet.
    await mainButton(page, 'Add task').last().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Subject').selectOption('hull')
    await dialog.getByLabel('Title').fill('Antifouling')
    await dialog.getByLabel('Due date (optional)').fill('2045-04-15')
    await dialog.getByLabel('Estimated cost (EUR)').fill('450')
    await submitDialog(page, 'Create task')

    await page.getByRole('main').getByText('Antifouling', { exact: true }).waitFor()
    const task = await BoatMaintenanceTask.findByOrFail('boatId', boat.id)
    assert.equal(task.subject, 'hull')
    assert.equal(task.status, 'open')
    assert.equal(task.dueAt?.toISODate(), '2045-04-15')
    assert.equal(Number(task.estimatedCost), 450)

    await mainButton(page, 'Edit task').click()
    await dialog.getByLabel('Title').fill('Antifouling and anodes')
    await submitDialog(page, 'Save')
    const card = page.getByRole('main').getByText('Antifouling and anodes', { exact: true })
    await card.waitFor()

    await mainButton(page, 'Mark done').click()
    await card.waitFor({ state: 'detached' })
    await task.refresh()
    assert.equal(task.title, 'Antifouling and anodes')
    assert.equal(task.status, 'done')
    assert.isNotNull(task.doneAt)
  })

  test('ajouter une tâche en saisie rapide puis la supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=tasks`)
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Quick add').fill('Grease the winches')
    await page.getByLabel('Quick add').press('Enter')
    const card = page.getByRole('main').getByText('Grease the winches', { exact: true })
    await card.waitFor()
    const task = await BoatMaintenanceTask.findByOrFail('title', 'Grease the winches')
    assert.equal(task.boatId, boat.id)
    assert.isNull(task.dueAt)

    await mainButton(page, 'Delete').click()
    await card.waitFor({ state: 'detached' })
    assert.isNull(await BoatMaintenanceTask.find(task.id))
  })

  test('enregistrer un événement avec une pièce, visible dans l’historique de la flotte', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=history`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Add event').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Subject').selectOption('hull')
    await dialog.getByLabel('Performed at').fill('2026-03-10')
    await dialog.getByLabel('Title').fill('Hull anode swap')
    await dialog.getByRole('button', { name: 'Add part' }).click()
    await dialog.getByLabel('Name', { exact: true }).fill('Zinc anode')
    await dialog.getByLabel('Qty').fill('2')
    await submitDialog(page, 'Create event')
    await openBoatTab(page, boat.id, 'history')

    await page.getByRole('main').getByText('Hull anode swap').first().waitFor()
    const event = await BoatMaintenanceEvent.query()
      .where('boatId', boat.id)
      .preload('parts')
      .firstOrFail()
    assert.equal(event.subject, 'hull')
    assert.equal(event.performedAt.toISODate(), '2026-03-10')
    assert.lengthOf(event.parts, 1)
    assert.equal(event.parts[0].name, 'Zinc anode')
    assert.equal(Number(event.parts[0].quantity), 2)

    // L'historique rend chaque ligne deux fois : version mobile masquée, version bureau.
    await gotoHydrated(page, '/maintenance/history')
    await page.getByRole('main').getByText('Hull anode swap').last().waitFor()
  })

  test('créer une fiche d’entretien, cocher ses étapes puis la terminer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=sheets`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'New sheet').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Sheet type').selectOption('entretien')
    await dialog.getByLabel('Title').fill('Yearly service')
    await submitDialog(page, 'Create sheet')
    await page.getByRole('heading', { name: 'Yearly service' }).waitFor()

    const readSheet = () =>
      BoatMaintenanceSheet.query()
        .where('boatId', boat.id)
        .preload('items', (items) => items.orderBy('position', 'asc'))
        .firstOrFail()
    const created = await readSheet()
    assert.equal(created.status, 'in_progress')
    assert.isTrue(created.items.every((item) => !item.isDone))

    const total = created.items.length
    for (const [index, item] of created.items.entries()) {
      // Chaque étape enregistrée recharge l'onglet et replie la fiche.
      await openBoatTab(page, boat.id, 'sheets')
      await mainButton(page, 'View steps').click()
      // La case à cocher n'a pas de nom accessible : on la prend dans la ligne de son libellé.
      await page
        .getByRole('main')
        .getByText(item.label, { exact: true })
        .locator('xpath=ancestor::div[.//button][1]')
        .getByRole('button')
        .first()
        .click()
      await page.getByText(`${index + 1}/${total} steps`).waitFor()
    }
    await mainButton(page, 'Mark as complete').click()
    await page.getByRole('main').getByText('Completed', { exact: true }).waitFor()

    const completed = await readSheet()
    assert.equal(completed.status, 'completed')
    assert.isTrue(completed.items.every((item) => item.isDone))
  })

  test('suivre un achat d’équipement jusqu’à « fait », puis le supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=equipmentActions`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, '+ Add an action').first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Label').fill('Spare bilge pump')
    await dialog.getByLabel('Estimated cost (optional)').fill('80')
    await submitDialog(page, 'Save')
    const card = page.getByRole('main').getByText('Spare bilge pump', { exact: true })
    await card.waitFor()
    const action = await BoatEquipmentAction.findByOrFail('boatId', boat.id)
    assert.equal(action.actionType, 'to_buy')
    assert.equal(action.status, 'pending')

    await mainButton(page, 'Edit').click()
    await dialog.locator('[name="status"]').selectOption('done')
    // Le passage à « fait » exige le coût réel.
    await dialog.getByLabel('Actual cost (optional)').fill('75')
    await submitDialog(page, 'Save')
    // « Done » est aussi un filtre : on filtre pour prouver le statut de la ligne.
    await openBoatTab(page, boat.id, 'equipmentActions')
    await mainButton(page, 'Pending').click()
    await card.waitFor({ state: 'detached' })
    await mainButton(page, 'Done').click()
    await card.waitFor()
    await action.refresh()
    assert.equal(action.status, 'done')
    assert.equal(Number(action.actualCost), 75)

    acceptNextConfirm(page)
    await mainButton(page, 'Delete').click()
    await card.waitFor({ state: 'detached' })
    assert.isNull(await BoatEquipmentAction.find(action.id))
  })
})
