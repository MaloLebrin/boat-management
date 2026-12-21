import { test } from '@japa/runner'
import BoatBrand from '#models/boat_brand'
import BoatModel from '#models/boat_model'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser } from '#tests/browser/helpers'

/**
 * Le choix d'un constructeur recharge la page (`router.reload` sur
 * `?brandId=`), ce qui la remonte : la saisie doit survivre (#571), et un
 * voilier sans hauteur de mât doit revenir en erreur de champ, pas en 500.
 */
async function seedCatalog() {
  const brands = await BoatBrand.createMany([
    { slug: 'jeanneau', name: 'Jeanneau', categories: ['sailboat'], isActive: true },
    { slug: 'beneteau', name: 'Bénéteau', categories: ['sailboat'], isActive: true },
  ])
  await BoatModel.createMany([
    {
      boatBrandId: brands[0].id,
      slug: 'sun-odyssey-410',
      name: 'Sun Odyssey 410',
      category: 'sailboat',
    },
    { boatBrandId: brands[1].id, slug: 'oceanis-40-1', name: 'Oceanis 40.1', category: 'sailboat' },
  ])
}

test.group('E2E · Boat form catalog comboboxes', (group) => {
  group.each.setup(() => truncateDb())

  test('typed values survive picking a brand, a model, then another brand', async ({
    browserContext,
    visit,
  }) => {
    await seedCatalog()
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/boats/new')
    await page.waitForLoadState('networkidle')
    await page.locator('#name').fill('Écume')
    await page.locator('#registrationNumber').fill('SM 123456')
    await page.locator('#yearBuilt').fill('2019')

    await page.locator('#manufacturer').fill('Jean')
    await page.getByRole('option', { name: 'Jeanneau' }).click()
    await page.waitForURL(/brandId=/, { waitUntil: 'commit' })
    await page.waitForLoadState('networkidle')
    // Provisoire : la page est remontée en fondu (`<Transition>` du layout) ;
    // une saisie pendant ce fondu part avec l'ancien formulaire.
    await page.waitForTimeout(800)

    await page.locator('#model').fill('Sun')
    await page.getByRole('option', { name: 'Sun Odyssey 410' }).click()

    await page.assertInputValue('#name', 'Écume')
    await page.assertInputValue('#registrationNumber', 'SM 123456')
    await page.assertInputValue('#yearBuilt', '2019')
    await page.assertInputValue('#manufacturer', 'Jeanneau')
    await page.assertInputValue('#model', 'Sun Odyssey 410')

    await page.locator('#manufacturer').fill('Bén')
    await page.getByRole('option', { name: 'Bénéteau' }).click()
    await page.waitForLoadState('networkidle')

    await page.assertInputValue('#name', 'Écume')
    await page.assertInputValue('#registrationNumber', 'SM 123456')
    await page.assertInputValue('#manufacturer', 'Bénéteau')
  })

  test('a sailboat without mast height comes back with a field error and keeps the input', async ({
    browserContext,
    visit,
    assert,
  }) => {
    await seedCatalog()
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/boats/new')
    await page.waitForLoadState('networkidle')
    await page.locator('#name').fill('Écume')
    await page.locator('#propulsionType').selectOption('sailboat')
    await page.locator('#manufacturer').fill('Jean')
    await page.getByRole('option', { name: 'Jeanneau' }).click()
    await page.waitForURL(/brandId=/, { waitUntil: 'commit' })
    await page.waitForLoadState('networkidle')
    // Provisoire : la page est remontée en fondu (`<Transition>` du layout) ;
    // une saisie pendant ce fondu part avec l'ancien formulaire.
    await page.waitForTimeout(800)

    const submit = page.locator('form[action="/boats"][method="post"] button[type="submit"]')
    await submit.click()
    await page.waitForLoadState('networkidle')

    await page.assertPath('/boats/new')
    await page.assertInputValue('#name', 'Écume')
    await page.assertInputValue('#manufacturer', 'Jeanneau')
    assert.isTrue(await page.locator('#mastHeightM').isVisible())

    await page.locator('#mastHeightM').fill('18.5')
    await submit.click()
    await page.waitForURL(/\/boats\/\d+$/)
    await page.assertTextContains('h1', 'Écume')
  })
})
