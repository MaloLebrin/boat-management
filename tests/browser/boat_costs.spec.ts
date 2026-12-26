import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatBudgetEntry from '#models/boat_budget_entry'
import BoatPortStay from '#models/boat_port_stay'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  acceptNextConfirm,
  fieldByLabel,
  mainRow,
  readDownload,
} from '#tests/browser/fleet_tech_helpers'

/** Exercice affiché : figé dans l'URL, pour ne pas dépendre du 31 décembre. */
const YEAR = 2025

test.group('E2E · Budget et simulateur du bateau', (group) => {
  group.each.setup(() => truncateDb())

  test('saisir une dépense et une escale, les exporter, puis supprimer la dépense', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/budget?year=${YEAR}`)
    await page.waitForLoadState('networkidle')
    const main = page.getByRole('main')
    const stayForm = main.locator('form').filter({ has: page.getByLabel('Port name') })
    const expenseForm = main.locator('form').filter({ hasText: 'Visible to the owner' })

    await fieldByLabel(expenseForm, 'Label').fill('Winter storage')
    await fieldByLabel(expenseForm, 'Amount (EUR)').fill('300')
    await fieldByLabel(expenseForm, 'Date').fill(`${YEAR}-03-11`)
    await fieldByLabel(expenseForm, 'Category').selectOption({ label: 'Other' })
    await expenseForm.getByRole('button', { name: 'Add', exact: true }).click()
    await mainRow(page, 'Winter storage').waitFor()

    await stayForm.getByLabel('Port name').fill('Camaret')
    await fieldByLabel(stayForm, 'Arrival date').fill(`${YEAR}-03-10`)
    await fieldByLabel(stayForm, 'Cost (EUR)').fill('120')
    await stayForm.getByRole('button', { name: 'Add', exact: true }).click()
    await mainRow(page, 'Camaret').waitFor()
    await main.getByText('€420.00', { exact: true }).waitFor()

    const entry = await BoatBudgetEntry.findByOrFail('boatId', boat.id)
    assert.equal(entry.label, 'Winter storage')
    assert.equal(Number(entry.amount), 300)
    assert.equal(entry.category, 'other')
    assert.isFalse(entry.visibleToOwner)
    const stay = await BoatPortStay.findByOrFail('boatId', boat.id)
    assert.equal(stay.portName, 'Camaret')
    assert.equal(Number(stay.cost), 120)

    const downloading = page.waitForEvent('download')
    await main.getByRole('link', { name: 'Export CSV' }).click()
    const csv = await readDownload(downloading)
    // L'export est agrégé par mois : la dépense et l'escale sont dans celui de mars.
    const march = csv.split('\n').find((line) => line.startsWith('March'))
    assert.exists(march)
    assert.include(march!, '300')
    assert.include(march!, '120')

    acceptNextConfirm(page)
    await mainRow(page, 'Winter storage').getByRole('button', { name: 'Delete' }).click()
    await mainRow(page, 'Winter storage').waitFor({ state: 'detached' })
    assert.isNull(await BoatBudgetEntry.find(entry.id))
    assert.isNotNull(await BoatPortStay.find(stay.id))
  })

  test('l’estimation du simulateur suit l’état déclaré de la coque', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { lengthM: 10 })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}`)
    await page.waitForLoadState('networkidle')
    const main = page.getByRole('main')
    await main.getByRole('link', { name: 'Estimate maintenance costs' }).click()
    await page.waitForURL('**/simulator')

    const estimateWith = async (hullState: string) => {
      await main.getByRole('button', { name: `Hull condition : ${hullState}` }).click()
      await main.getByRole('button', { name: 'Safety equipment condition : New' }).click()
      await main.getByRole('heading', { name: 'Your annual budget estimate' }).waitFor()
      return main.getByText(/^between €/).innerText()
    }

    const withNewHull = await estimateWith('New')
    await main.getByRole('button', { name: 'Start over' }).click()
    const withWornHull = await estimateWith('Needs replacement')

    const lowerBound = (range: string) => Number(range.replace(/,/g, '').match(/€(\d+)/)?.[1])
    assert.isAbove(lowerBound(withNewHull), 0)
    assert.isAbove(lowerBound(withWornHull), lowerBound(withNewHull))
  })
})
