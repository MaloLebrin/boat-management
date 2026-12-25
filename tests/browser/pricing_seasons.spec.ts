import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import PricingSeason from '#models/pricing_season'
import { PricingSeasonFactory } from '#database/factories/pricing_season_factory'
import { createBoatForUser, createEnterpriseAdminUser } from '#tests/browser/helpers'
import { field } from '#tests/browser/rental_helpers'
import { truncateDb } from '#tests/utils/db'

/** Deux bateaux : une flotte d'un seul bateau n'affiche pas le choix de portée. */
async function decor() {
  const user = await createEnterpriseAdminUser()
  const boat = await createBoatForUser(user, { name: 'Ondine' })
  await createBoatForUser(user, { name: 'Sirocco' })
  return { user, boat }
}

async function decorWithSeason() {
  const base = await decor()
  const season = await PricingSeasonFactory.merge({
    organizationId: base.user.organizationId!,
    name: 'Haute saison',
    startsOn: DateTime.fromISO('2030-07-01'),
    endsOn: DateTime.fromISO('2030-08-31'),
    dailyPrice: '350.00',
  }).create()
  return { ...base, season }
}

test.group('E2E · Saisons tarifaires', (group) => {
  group.each.setup(() => truncateDb())

  test('créer une saison à prix fixe pour un bateau', async ({ browserContext, visit, assert }) => {
    const { user, boat } = await decor()
    await browserContext.loginAs(user)

    const page = await visit('/pricing/seasons')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '+ New season' }).first().click()
    const form = page.locator('form').filter({ hasText: 'Season name' })
    await field(form, 'Boat (optional, leave empty for global)').selectOption({ label: 'Ondine' })
    await field(form, 'Season name').fill('Haute saison')
    await field(form, 'Start date').fill('2030-07-01')
    await field(form, 'End date').fill('2030-08-31')
    await form.getByRole('button', { name: 'Fixed daily price' }).click()
    await field(form, 'Daily price').fill('350')
    await field(form, 'Priority').fill('5')
    await form.getByRole('button', { name: 'Save' }).click()
    await form.waitFor({ state: 'detached' })
    await page.getByText('Haute saison').waitFor()
    await page.getByText('Priority: 5').waitFor()

    const season = await PricingSeason.findByOrFail('name', 'Haute saison')
    assert.equal(season.organizationId, user.organizationId)
    assert.equal(season.boatId, boat.id)
    assert.equal(season.startsOn.toISODate(), '2030-07-01')
    assert.equal(season.endsOn.toISODate(), '2030-08-31')
    assert.equal(Number(season.dailyPrice), 350)
    assert.isNull(season.multiplier)
    assert.equal(season.priority, 5)
  })

  test("passer une saison d'un prix fixe à un coefficient", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, season } = await decorWithSeason()
    await browserContext.loginAs(user)

    const page = await visit('/pricing/seasons')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const form = page.locator('form').filter({ hasText: 'Season name' })
    await field(form, 'Season name').fill('Été')
    await form.getByRole('button', { name: 'Multiplier' }).click()
    await field(form, 'Multiplier').fill('1.5')
    await form.getByRole('button', { name: 'Save' }).click()
    await form.waitFor({ state: 'detached' })
    await page.getByText('Été').waitFor()

    await season.refresh()
    assert.equal(season.name, 'Été')
    assert.isNull(season.dailyPrice)
    assert.equal(Number(season.multiplier), 1.5)
    assert.equal(season.startsOn.toISODate(), '2030-07-01')
  })

  test('supprimer une saison après confirmation', async ({ browserContext, visit, assert }) => {
    const { user, season } = await decorWithSeason()
    await browserContext.loginAs(user)

    const page = await visit('/pricing/seasons')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Delete pricing season' })
    assert.isNotNull(await PricingSeason.find(season.id))
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByText('No pricing seasons').waitFor()

    assert.isNull(await PricingSeason.find(season.id))
  })
})
