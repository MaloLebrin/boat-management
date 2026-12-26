import { test } from '@japa/runner'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'
import { truncateDb } from '#tests/utils/db'
import BoatFuelLog from '#models/boat_fuel_log'
import NavigationLog from '#models/navigation_log'
import NavigationLogEntry from '#models/navigation_log_entry'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { acceptNextConfirm, mainButton, openBoatTab } from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Journal de bord et carburant', (group) => {
  group.each.setup(() => truncateDb())

  test('ouvrir une sortie, noter un point puis la clôturer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=navigation-logs`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, '+ New trip').first().click()
    await page.getByLabel('Departure', { exact: true }).fill('2026-03-10T08:00')
    await page.getByLabel('Departure port').fill('Brest')
    await page.getByLabel('Crew count (optional)').fill('3')
    await mainButton(page, 'Save').click()

    await page.getByRole('main').getByText('Underway').first().waitFor()
    const log = await NavigationLog.findByOrFail('boatId', boat.id)
    assert.equal(log.status, 'in_progress')
    assert.equal(log.departurePortName, 'Brest')
    assert.equal(log.crewCount, 3)

    await mainButton(page, '+ Add a log point').click()
    await page.getByLabel('Sails / point of sail').fill('Main 1 reef')
    await page.locator('main [name="note"]').fill('Wind picking up')
    const pointSaved = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && response.url().endsWith(`/${log.id}/entries`)
    )
    await mainButton(page, 'Save point').click()
    await pointSaved

    await page
      .getByRole('main')
      .getByRole('link', { name: /details/ })
      .first()
      .click()
    await page.waitForURL(`**/navigation-logs/${log.id}`)
    await page.getByText('Wind picking up').waitFor()
    const entry = await NavigationLogEntry.findByOrFail('navigationLogId', log.id)
    assert.equal(entry.sailConfig, 'Main 1 reef')
    assert.equal(entry.note, 'Wind picking up')

    await openBoatTab(page, boat.id, 'navigation-logs')
    await mainButton(page, 'Close trip').first().click()
    await page.getByLabel('Arrival', { exact: true }).fill('2026-03-10T17:30')
    await page.getByLabel('Arrival port').fill('Camaret')
    await page.getByLabel('Distance (nautical miles, optional)').fill('18')
    await page.locator('main form').getByRole('button', { name: 'Close trip' }).click()
    await page.getByRole('main').getByText('Underway').waitFor({ state: 'detached' })
    await page
      .getByRole('main')
      .getByText(/Camaret/)
      .first()
      .waitFor()

    await log.refresh()
    assert.equal(log.status, 'completed')
    assert.equal(log.arrivalPortName, 'Camaret')
    assert.equal(Number(log.distanceNm), 18)
  })

  test('enregistrer un plein puis le supprimer', async ({ browserContext, visit, assert }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { name: 'Thirsty Trawler' })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=fuel`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, '+ Add fuel log').first().click()
    await page.getByLabel('Date', { exact: true }).fill('2026-03-10')
    await page.getByLabel('Quantity (L)').fill('80')
    await page.getByLabel('Total cost (EUR, optional)').fill('152')
    await page.getByLabel('Supplier (optional)').fill('Station du port')
    await mainButton(page, 'Save').click()

    await page.getByRole('main').getByText('1 fill-up').waitFor()
    const log = await BoatFuelLog.findByOrFail('boatId', boat.id)
    assert.equal(log.fueledAt.toISODate(), '2026-03-10')
    assert.equal(Number(log.quantityLiters), 80)
    assert.equal(Number(log.totalCost), 152)
    assert.equal(log.supplier, 'Station du port')

    acceptNextConfirm(page)
    await mainButton(page, 'Delete').click()
    await page.getByRole('main').getByText('No fuel logs recorded.').waitFor()
    assert.isNull(await BoatFuelLog.find(log.id))
  })

  test("un libellé de l'onglet Carburant ne vise pas le plein rapide de la sortie en cours (#1280)", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await NavigationLogFactory.merge({
      boatId: boat.id,
      organizationId: user.organizationId!,
      status: 'in_progress',
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=fuel`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Refuel').click()
    await mainButton(page, '+ Add fuel log').first().click()

    const forms = page.locator('main form').filter({ has: page.locator('[name="quantityLiters"]') })
    await forms.nth(1).waitFor()
    for (const index of [0, 1]) {
      const form = forms.nth(index)
      await form.getByText('Quantity (L)').click()
      const focused = await form
        .locator('[name="quantityLiters"]')
        .evaluate((el) => el.matches(':focus'))
      assert.isTrue(focused, index === 0 ? 'plein rapide' : 'onglet Carburant')
    }
  })
})
