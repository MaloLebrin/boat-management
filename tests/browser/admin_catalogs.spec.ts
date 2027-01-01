import { test } from '@japa/runner'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import EngineBrand from '#models/engine_brand'
import EngineModel from '#models/engine_model'
import { createPlatformAdmin, openAdminSection } from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

test.group('E2E · Back-office : référentiels (#1362)', (group) => {
  group.each.setup(() => truncateDb())

  test('corriger une marque, y ajouter un modèle, puis retrouver les deux au journal', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const yamaha = await EngineBrand.create({
      slug: 'yamaha',
      name: 'Yamahaa',
      families: ['outboard_thermal'],
      isActive: true,
    })
    const boat = await BoatFactory.with('organization').create()
    await BoatEngineFactory.merge({ boatId: boat.id, brand: 'Yamahaa', model: 'F150' }).create()
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    await openAdminSection(page, 'Catalogs', '/admin/catalogs')
    await page.getByRole('button', { name: 'Engine brands', exact: true }).click()
    await page.waitForURL('**/admin/catalogs/engine-brands')
    await page.getByRole('link', { name: 'Correct Yamahaa' }).click()
    await page.waitForURL(`**/admin/catalogs/engine-brands/${yamaha.id}/edit`)

    const notice = page.getByTestId('admin-catalog-usage-notice')
    await notice.getByText('1 with matching text · 1 organization').waitFor()
    await page.getByLabel('Name', { exact: true }).fill('Yamaha')
    await page.getByRole('button', { name: 'Save the correction' }).click()
    await page.getByRole('heading', { name: 'Correct “Yamaha”' }).waitFor()
    // L'ancien nom est un alias : le moteur du client reste rapproché.
    await notice.getByText('1 with matching text · 1 organization').waitFor()
    assert.equal(await page.getByLabel('Aliases').inputValue(), 'Yamahaa')

    await page.goto(`/admin/catalogs/engine-models/create?parent=${yamaha.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Name', { exact: true }).fill('F150')
    await page.getByLabel('Family').selectOption('outboard_thermal')
    await page.getByLabel('Power (hp)').fill('150')
    await page.getByRole('button', { name: 'Add to the catalog' }).click()
    await page.waitForURL('**/admin/catalogs/engine-models?q=F150')
    const model = await EngineModel.findByOrFail('slug', 'f150')
    await page.getByTestId(`admin-catalog-row-${model.id}`).getByText('Edited here').waitFor()

    await openAdminSection(page, 'Log', '/admin/actions')
    await page.getByRole('link', { name: 'Engine brands · Yamaha' }).waitFor()
    await page.getByRole('link', { name: 'Engine models · F150' }).waitFor()
    await page.getByText('Changed: Name, Aliases').waitFor()
  })
})
