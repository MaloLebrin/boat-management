import { test } from '@japa/runner'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import Tag from '#models/tag'
import Tagging from '#models/tagging'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'

/**
 * Le champ de tags d'un `<Form>` (#1255) part par des champs cachés que seul un
 * vrai formulaire sérialise : ajouter un tag, puis les retirer tous.
 */
test.group('E2E · Engine tags', (group) => {
  group.each.setup(() => truncateDb())

  test('tags are saved from the engine form, filter the list, and can all be removed', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { name: 'Alizé' })
    const engine = await BoatEngineFactory.merge({ boatId: boat.id, brand: 'Yanmar' }).create()
    await BoatEngineFactory.merge({ boatId: boat.id, brand: 'Nanni' }).create()
    await browserContext.loginAs(user)
    const engineUrl = `/boats/${boat.id}/engines/${engine.id}`

    const page = await visit(`${engineUrl}/edit`)
    await page.waitForLoadState('networkidle')
    const submit = page.locator('main form button[type="submit"]')
    await page.locator('#engine-tags').fill('Hivernage')
    await page.locator('#engine-tags').press('Enter')
    await page.locator('#engine-tags').fill('Urgent')
    await page.locator('#engine-tags').press('Enter')
    await submit.click()
    await page.waitForURL(new RegExp(`${engineUrl}$`))
    assert.lengthOf(await Tagging.query().where('boatEngineId', engine.id), 2)

    await page.getByTestId('tag-list').getByRole('link', { name: 'Hivernage' }).click()
    await page.waitForURL(/\/engines\?tag=\d+$/)
    await page.locator('tbody tr').filter({ hasText: 'Yanmar' }).waitFor()
    assert.equal(await page.locator('tbody tr').count(), 1)

    await page.goto(`${engineUrl}/edit`)
    await page.waitForLoadState('networkidle')
    await page.locator('#engine-tags').press('Backspace')
    await page.locator('#engine-tags').press('Backspace')
    await submit.click()
    await page.waitForURL(new RegExp(`${engineUrl}$`))
    assert.lengthOf(await Tagging.query().where('boatEngineId', engine.id), 0)
    assert.lengthOf(await Tag.all(), 2)
  })

  test('a part added from its modal keeps its tag', async ({ browserContext, visit, assert }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/engines/${engine.id}?tab=parts`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Add a part' }).click()
    await page.locator('#part-designation').fill('Turbine')
    await page.locator('#part-tags').fill('Urgent')
    await page.locator('#part-tags').press('Enter')
    await page.getByRole('dialog').locator('button[type="submit"]').click()

    await page.locator('tbody').getByTestId('tag-list').waitFor()
    assert.lengthOf(await Tagging.query().whereNotNull('boatEnginePartId'), 1)
  })
})
