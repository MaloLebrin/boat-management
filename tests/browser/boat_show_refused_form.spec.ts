import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type { Locator, Page } from 'playwright'
import { truncateDb } from '#tests/utils/db'
import type Boat from '#models/boat'
import BoatDocument from '#models/boat_document'
import BoatEquipmentAction from '#models/boat_equipment_action'
import BoatFuelLog from '#models/boat_fuel_log'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import BoatMaintenanceSheet from '#models/boat_maintenance_sheet'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { gotoHydrated, mainButton } from '#tests/browser/fleet_tech_helpers'

/**
 * Les deux façons d'arriver sur un onglet. La seconde compte : l'URL connue
 * d'Inertia reste alors `/boats/:id`, et la réponse revient sur `?tab=…`.
 */
const ARRIVALS = ['par son adresse', 'en cliquant'] as const
type Arrival = (typeof ARRIVALS)[number]

interface BoatTab {
  key: string
  group: string
  label: string
}

const TABS = {
  adminDocs: { key: 'admin-docs', group: 'Documents', label: 'Admin docs' },
  history: { key: 'history', group: 'Maintenance', label: 'History' },
  sheets: { key: 'sheets', group: 'Maintenance', label: 'Sheets' },
  equipmentActions: {
    key: 'equipmentActions',
    group: 'Maintenance',
    label: 'Purchases/repairs',
  },
  fuel: { key: 'fuel', group: 'Navigation', label: 'Fuel' },
} satisfies Record<string, BoatTab>

async function openTab(page: Page, boat: Boat, tab: BoatTab, arrival: Arrival): Promise<void> {
  // Un échec nomme alors l'élément attendu, au lieu d'épuiser le délai du test.
  page.setDefaultTimeout(15_000)
  if (arrival === 'par son adresse') {
    await gotoHydrated(page, `/boats/${boat.id}?tab=${tab.key}`)
    return
  }
  await gotoHydrated(page, `/boats/${boat.id}`)
  await mainButton(page, tab.group).first().click()
  await page.waitForURL(/tab=/)
  await mainButton(page, tab.label).click()
  await page.waitForURL(`**/boats/${boat.id}?tab=${tab.key}`)
}

/**
 * Clique, puis attend que la page ait fini de se recharger : réponse au refus
 * **et** groupes de props différées, dont l'arrivée remontait l'onglet.
 */
async function submitAndSettle(page: Page, button: Locator): Promise<void> {
  const answered = page.waitForResponse((response) => response.request().method() !== 'GET')
  await button.click()
  await answered
  await page.waitForLoadState('networkidle')
}

test.group('E2E · Fiche bateau : saisie refusée (#1287)', (group) => {
  group.each.setup(() => truncateDb())

  test('papier administratif à la date illisible ({$self})')
    .with([...ARRIVALS])
    .run(async ({ browserContext, visit, assert }, arrival) => {
      const user = await createAdminUser()
      const boat = await createBoatForUser(user)
      await browserContext.loginAs(user)
      const page = await visit(`/boats/${boat.id}`)
      await openTab(page, boat, TABS.adminDocs, arrival)

      await mainButton(page, '+ Add document').click()
      const dialog = page.getByRole('dialog')
      await dialog.locator('[name="referenceNumber"]').fill('POL-2030')
      await dialog.locator('[name="expiresAt"]').fill('31/12/2030')
      await submitAndSettle(page, dialog.getByRole('button', { name: 'Save', exact: true }))

      await dialog.locator('[name="expiresAt"][aria-invalid="true"]').waitFor()
      assert.equal(await dialog.locator('[name="expiresAt"]').inputValue(), '31/12/2030')
      assert.equal(await dialog.locator('[name="referenceNumber"]').inputValue(), 'POL-2030')

      await dialog.locator('[name="expiresAt"]').fill('2030-12-31')
      await submitAndSettle(page, dialog.getByRole('button', { name: 'Save', exact: true }))
      await dialog.waitFor({ state: 'detached' })
      await page.getByRole('main').getByText('POL-2030').waitFor()
      const document = await BoatDocument.findByOrFail('boatId', boat.id)
      assert.equal(document.expiresAt?.toISODate(), '2030-12-31')
    })

  test('événement au titre d’un caractère ({$self})')
    .with([...ARRIVALS])
    .run(async ({ browserContext, visit, assert }, arrival) => {
      const user = await createAdminUser()
      const boat = await createBoatForUser(user)
      await browserContext.loginAs(user)
      const page = await visit(`/boats/${boat.id}`)
      await openTab(page, boat, TABS.history, arrival)

      await mainButton(page, 'Add event').click()
      const dialog = page.getByRole('dialog')
      const submit = dialog.getByRole('button', { name: 'Create event', exact: true })
      await dialog.getByLabel('Performed at').fill('2026-03-10')
      await dialog.getByLabel('Title').fill('x')
      await dialog.locator('[name="notes"]').fill('Long notes')
      await submitAndSettle(page, submit)

      await dialog.locator('[name="title"][aria-invalid="true"]').waitFor()
      assert.equal(await dialog.getByLabel('Title').inputValue(), 'x')
      assert.equal(await dialog.locator('[name="notes"]').inputValue(), 'Long notes')
      assert.equal(await dialog.getByLabel('Performed at').inputValue(), '2026-03-10')

      await dialog.getByLabel('Title').fill('Hull check')
      await submitAndSettle(page, submit)
      await dialog.waitFor({ state: 'detached' })
      const event = await BoatMaintenanceEvent.findByOrFail('boatId', boat.id)
      assert.equal(event.title, 'Hull check')
    })

  test('après un événement enregistré, la modale repart vierge', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)
    const page = await visit(`/boats/${boat.id}`)
    // Arrivé en cliquant, l'onglet n'est pas remonté par la réponse.
    await openTab(page, boat, TABS.history, 'en cliquant')

    await mainButton(page, 'Add event').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Performed at').fill('2026-03-10')
    await dialog.getByLabel('Title').fill('Hull check')
    await dialog.locator('[name="notes"]').fill('Long notes')
    await submitAndSettle(page, dialog.getByRole('button', { name: 'Create event', exact: true }))
    await dialog.waitFor({ state: 'detached' })
    await page.getByRole('main').getByText('Hull check').waitFor()

    await mainButton(page, 'Add event').click()
    assert.equal(await dialog.getByLabel('Title').inputValue(), '')
    assert.equal(await dialog.locator('[name="notes"]').inputValue(), '')
    assert.equal(await dialog.getByLabel('Performed at').inputValue(), '')
  })

  test('fiche d’entretien au titre d’un caractère ({$self})')
    .with([...ARRIVALS])
    .run(async ({ browserContext, visit, assert }, arrival) => {
      const user = await createAdminUser()
      const boat = await createBoatForUser(user)
      await browserContext.loginAs(user)
      const page = await visit(`/boats/${boat.id}`)
      await openTab(page, boat, TABS.sheets, arrival)

      await mainButton(page, 'New sheet').click()
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('Title').fill('x')
      await dialog.locator('[name="notes"]').fill('Long notes')
      await submitAndSettle(page, dialog.getByRole('button', { name: 'Create sheet', exact: true }))

      await dialog.locator('[name="title"][aria-invalid="true"]').waitFor()
      assert.equal(await dialog.getByLabel('Title').inputValue(), 'x')
      assert.equal(await dialog.locator('[name="notes"]').inputValue(), 'Long notes')
      assert.isNull(await BoatMaintenanceSheet.findBy('boatId', boat.id))
    })

  test('plein à 0 L ({$self})')
    .with([...ARRIVALS])
    .run(async ({ browserContext, visit, assert }, arrival) => {
      const user = await createAdminUser()
      const boat = await createBoatForUser(user)
      await browserContext.loginAs(user)
      const page = await visit(`/boats/${boat.id}`)
      await openTab(page, boat, TABS.fuel, arrival)

      await mainButton(page, '+ Add fuel log').first().click()
      await page.getByLabel('Quantity (L)').fill('0')
      await page.getByLabel('Supplier (optional)').fill('Station du port')
      // Le navigateur refuse 0 de lui-même (`min`) : on vise ici le refus du serveur.
      await page.locator('main form').evaluateAll((forms) => {
        for (const form of forms) (form as unknown as { noValidate: boolean }).noValidate = true
      })
      await submitAndSettle(page, mainButton(page, 'Save'))

      await page.locator('main [name="quantityLiters"][aria-invalid="true"]').waitFor()
      assert.equal(await page.getByLabel('Supplier (optional)').inputValue(), 'Station du port')
      assert.isNull(await BoatFuelLog.findBy('boatId', boat.id))
    })

  test('achat passé à « fait » sans coût réel ({$self})')
    .with([...ARRIVALS])
    .run(async ({ browserContext, visit, assert }, arrival) => {
      const user = await createAdminUser()
      const boat = await createBoatForUser(user)
      const action = await BoatEquipmentAction.create({
        boatId: boat.id,
        organizationId: user.organizationId!,
        actionType: 'to_buy',
        status: 'pending',
        label: 'Spare bilge pump',
        createdBy: user.id,
      })
      await browserContext.loginAs(user)
      const page = await visit(`/boats/${boat.id}`)
      await openTab(page, boat, TABS.equipmentActions, arrival)

      await mainButton(page, 'Edit').click()
      const dialog = page.getByRole('dialog')
      const submit = dialog.getByRole('button', { name: 'Save', exact: true })
      await dialog.locator('[name="notes"]').fill('Long notes')
      await dialog.locator('[name="status"]').selectOption('done')
      await submitAndSettle(page, submit)

      await dialog.locator('[name="actualCost"][aria-invalid="true"]').waitFor()
      assert.equal(await dialog.locator('[name="notes"]').inputValue(), 'Long notes')
      assert.equal(await dialog.locator('[name="status"]').inputValue(), 'done')

      await dialog.locator('[name="actualCost"]').fill('75')
      await submitAndSettle(page, submit)
      await dialog.waitFor({ state: 'detached' })
      await action.refresh()
      assert.equal(action.status, 'done')
      assert.equal(action.notes, 'Long notes')
    })

  test('cocher une étape laisse la fiche d’entretien dépliée ({$self})')
    .with([...ARRIVALS])
    .run(async ({ browserContext, visit, assert }, arrival) => {
      const user = await createAdminUser()
      const boat = await createBoatForUser(user)
      const sheet = await BoatMaintenanceSheet.create({
        boatId: boat.id,
        type: 'entretien',
        status: 'in_progress',
        title: 'Yearly service',
        performedAt: DateTime.fromISO('2026-03-10'),
      })
      await sheet.related('items').createMany([
        { label: 'Check the anodes', position: 0, isDone: false },
        { label: 'Grease the winches', position: 1, isDone: false },
      ])
      await browserContext.loginAs(user)
      const page = await visit(`/boats/${boat.id}`)
      await openTab(page, boat, TABS.sheets, arrival)

      await mainButton(page, 'View steps').click()
      for (const [index, label] of ['Check the anodes', 'Grease the winches'].entries()) {
        const checkbox = page
          .getByRole('main')
          .getByText(label, { exact: true })
          .locator('xpath=ancestor::div[.//button][1]')
          .getByRole('button')
          .first()
        await submitAndSettle(page, checkbox)
        await page.getByText(`${index + 1}/2 steps`).waitFor()
        assert.isTrue(await page.getByText(label, { exact: true }).isVisible())
      }
    })
})
