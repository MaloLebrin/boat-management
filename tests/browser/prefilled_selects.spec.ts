import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { truncateDb } from '#tests/utils/db'
import Organization from '#models/organization'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatRigFactory } from '#database/factories/boat_rig_factory'
import { BoatSailFactory } from '#database/factories/boat_sail_factory'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'

/**
 * Enregistrer sans toucher aux listes déroulantes, page ouverte par son URL (#1284).
 *
 * Les listes déroulantes rendues par le serveur montraient leur première
 * option au lieu de la valeur enregistrée, et l'envoi l'écrivait en base. Une
 * navigation interne ne voit pas le défaut : la page est alors rendue par Vue.
 */
async function saveForm(page: Page, field: string): Promise<void> {
  await page.waitForLoadState('networkidle')
  const form = page.locator('form').filter({ has: page.locator(`select[name="${field}"]`) })
  const saved = page.waitForResponse((response) =>
    ['POST', 'PUT', 'PATCH'].includes(response.request().method())
  )
  await form.locator('button[type="submit"]').click()
  await saved
  await page.waitForLoadState('networkidle')
}

test.group('Browser | Listes déroulantes préremplies', (group) => {
  group.each.setup(() => truncateDb())

  test('le bateau garde sa propulsion et son matériau de coque', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, {
      propulsionType: 'motorboat',
      hullMaterial: 'aluminum',
    })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/edit`)
    await page.waitForLoadState('networkidle')
    await page.locator('input[name="name"]').fill('Belle Étoile')
    await saveForm(page, 'propulsionType')

    await boat.refresh()
    assert.equal(boat.name, 'Belle Étoile')
    assert.equal(boat.propulsionType, 'motorboat')
    assert.equal(boat.hullMaterial, 'aluminum')
  })

  test('le moteur, la voile et le gréement gardent leurs valeurs', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { propulsionType: 'sailboat' })
    const engine = await BoatEngineFactory.merge({
      boatId: boat.id,
      kind: 'outboard',
      fuel: 'essence',
      status: 'in_maintenance',
    }).create()
    const sail = await BoatSailFactory.merge({
      boatId: boat.id,
      sailType: 'genoa',
      material: 'laminate',
      status: 'in_maintenance',
    }).create()
    const rig = await BoatRigFactory.merge({
      boatId: boat.id,
      rigType: 'ketch',
      status: 'worn',
    }).create()
    await browserContext.loginAs(user)

    const base = `/boats/${boat.id}`
    await saveForm(await visit(`${base}/engines/${engine.id}/edit`), 'kind')
    await saveForm(await visit(`${base}/sails/${sail.id}/edit`), 'sailType')
    await saveForm(await visit(`${base}/rig/edit`), 'rigType')

    await Promise.all([engine.refresh(), sail.refresh(), rig.refresh()])
    assert.deepEqual(
      [engine.kind, engine.fuel, engine.status],
      ['outboard', 'essence', 'in_maintenance']
    )
    assert.deepEqual(
      [sail.sailType, sail.material, sail.status],
      ['genoa', 'laminate', 'in_maintenance']
    )
    assert.deepEqual([rig.rigType, rig.status], ['ketch', 'worn'])
  })

  test("renommer l'organisation ne change pas sa devise", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const organization = await Organization.findOrFail(user.organizationId)
    await organization.merge({ currency: 'GBP' }).save()
    await browserContext.loginAs(user)

    const page = await visit('/settings/org')
    await page.waitForLoadState('networkidle')
    await page.locator('input[name="name"]').fill('Croisières du Ponant')
    await saveForm(page, 'currency')

    await organization.refresh()
    assert.equal(organization.name, 'Croisières du Ponant')
    assert.equal(organization.currency, 'GBP')
  })
})
