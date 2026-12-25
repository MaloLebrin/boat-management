import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import type { Page } from 'playwright'
import Boat from '#models/boat'
import SimulatorLead from '#models/simulator_lead'
import SimulatorShare from '#models/simulator_share'
import { createAdminUser } from '#tests/browser/helpers'
import { openSecondBrowser } from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Ce qu'on fait de l'estimation du simulateur public (#1272). Le wizard et le
 * passage à l'inscription : `simulator_to_signup.spec.ts`.
 */

const SIMULATOR = '/en/maintenance-cost-simulator'

/** Bateau à moteur, tout en bon état : mène jusqu'à l'estimation. */
async function runSimulation(page: Page, lengthM = '8.5'): Promise<void> {
  await page.waitForLoadState('networkidle')
  await page.locator('[aria-label="Motorboat"]').click()
  await page.locator('#lengthM').fill(lengthM)
  await page.locator('#yearBuilt').fill('2015')
  await page.locator('[aria-label="B - Coastal (waves <= 4m)"]').click()
  await page.getByRole('button', { name: 'Next →' }).click()
  await page.locator('[aria-label="Outdoors"]').click()
  await page.getByRole('button', { name: 'Next →' }).click()
  for (const label of ['Hull condition', 'Engine condition', 'Safety equipment condition']) {
    const card = page.locator(`[aria-label="${label} : Good condition"]`)
    await card.click()
    // La carte choisie avance seule vers l'étape suivante.
    await card.waitFor({ state: 'detached' })
  }
  await page.getByRole('heading', { name: 'Your annual budget estimate' }).waitFor()
}

function annualRange(page: Page): Promise<string> {
  return page.getByText(/^between .+ and .+$/).innerText()
}

test.group("E2E · Simulateur : suites de l'estimation (#1272)", (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => () => mail.restore())

  test('partager ses résultats : un autre visiteur lit la même estimation', async ({
    browser,
    visit,
    assert,
  }) => {
    const page = await visit(SIMULATOR)
    await runSimulation(page)
    const estimate = await annualRange(page)

    await page.getByRole('button', { name: 'Share these results' }).click()
    await page.waitForURL('**/simulator/r/*')
    const share = await SimulatorShare.query().firstOrFail()
    assert.isTrue(new URL(page.url()).pathname.endsWith(`/simulator/r/${share.token}`))

    const visitorContext = await openSecondBrowser(browser)
    const visitorPage = await visitorContext.visit(new URL(page.url()).pathname)
    await visitorPage.waitForLoadState('networkidle')
    await visitorPage
      .getByRole('heading', { level: 1, name: 'Shared simulation results' })
      .waitFor()
    assert.equal(await annualRange(visitorPage), estimate)

    await visitorPage.getByRole('link', { name: 'Launch the free simulator' }).click()
    await visitorPage.waitForURL(`**${SIMULATOR}`)
    await visitorContext.close()
  })

  test('recevoir le rapport par e-mail', async ({ visit, assert }) => {
    const { messages } = mail.fake()
    const page = await visit(SIMULATOR)
    await runSimulation(page, '8')

    await page.getByPlaceholder('your@email.com').fill('skipper@example.com')
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await page.getByText('Your estimate has been sent!').waitFor()

    const lead = await SimulatorLead.findByOrFail('email', 'skipper@example.com')
    assert.equal(lead.boatType, 'motorboat')
    assert.equal(Number(lead.lengthM), 8)
    messages.assertSent((message) => message.hasTo('skipper@example.com'))
  })

  test('connecté, ajouter le bateau simulé à sa flotte', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)
    const page = await visit(SIMULATOR)
    await runSimulation(page)

    await page.getByRole('button', { name: 'Add this boat to my fleet' }).click()
    await page.waitForURL(/\/boats\/\d+$/)

    const boats = await Boat.query().where('organizationId', user.organizationId!)
    assert.lengthOf(boats, 1)
    assert.include(page.url(), `/boats/${boats[0].id}`)
    assert.equal(boats[0].propulsionType, 'motorboat')
    assert.equal(Number(boats[0].lengthM), 8.5)
  })
})
