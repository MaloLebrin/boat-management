import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import AiPartSearchConversation from '#models/ai_part_search_conversation'
import type User from '#models/user'
import BoatEngineRepairCartItem from '#models/boat_engine_repair_cart_item'
import EngineBrand from '#models/engine_brand'
import EngineModel from '#models/engine_model'
import EnginePartReference from '#models/engine_part_reference'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { YAMAHA_REFERENCE_PATTERN } from '#shared/helpers/spare_parts'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { gotoHydrated, mainButton, mainRow, readDownload } from '#tests/browser/fleet_tech_helpers'

/** Yamaha 4AS : catalogue, référence de turbine, et un moteur de la flotte. */
async function seedYamahaEngine(user: User) {
  const brand = await EngineBrand.create({
    slug: 'yamaha',
    name: 'Yamaha',
    country: 'JP',
    families: ['outboard_thermal'],
    aliases: ['yamaha'],
    isActive: true,
    referencePattern: YAMAHA_REFERENCE_PATTERN,
  })
  const model = await EngineModel.create({
    engineBrandId: brand.id,
    slug: '4as',
    name: '4AS',
    modelCode: '6E0',
    family: 'outboard_thermal',
    strokeType: '2_stroke',
    fuel: 'essence',
  })
  await EnginePartReference.create({
    engineModelId: model.id,
    partKey: 'lower-unit.impeller',
    reference: '6E0-44352-00',
    sourceLabel: 'Catalogue Partzilla — Yamaha',
    sourceUrl: 'https://www.partzilla.com/catalog/yamaha',
  })
  const boat = await createBoatForUser(user)
  const engine = await BoatEngineFactory.merge({
    boatId: boat.id,
    kind: 'outboard',
    fuel: 'essence',
    strokeType: '2_stroke',
    family: 'outboard_2t',
    brand: 'Yamaha',
    model: '4AS',
    serialNumber: '6E0-S-123456',
  }).create()
  return { boat, engine }
}

test.group('E2E · Pièces détachées', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreFakeAiProvider())

  test('identifier une pièce, composer la liste de réparation et l’exporter', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const { engine } = await seedYamahaEngine(user)
    await browserContext.loginAs(user)

    const page = await visit('/spare-parts')
    await page.waitForLoadState('networkidle')
    const main = page.getByRole('main')
    await main.getByRole('link', { name: /Yamaha 4AS/ }).click()
    await page.waitForURL(`**/engines/${engine.id}/spare-parts`)
    await main.getByRole('link', { name: /Lower unit and water pump/ }).click()
    await page.waitForURL('**/assemblies/lower-unit')

    await mainRow(page, '6E0-44352-00').first().getByRole('button', { name: 'Add to list' }).click()
    await mainRow(page, '×1').first().waitFor()
    const item = await BoatEngineRepairCartItem.findByOrFail('boatEngineId', engine.id)
    assert.equal(item.partKey, 'lower-unit.impeller')
    assert.equal(item.quantity, 1)

    await gotoHydrated(page, `/boats/${engine.boatId}/engines/${engine.id}/spare-parts`)
    const line = main.getByRole('listitem').filter({ has: page.getByLabel('Noted reference') })
    await line.getByRole('button', { name: '+', exact: true }).click()
    await line.getByText('2', { exact: true }).waitFor()
    await item.refresh()
    assert.equal(item.quantity, 2)

    const downloading = page.waitForEvent('download')
    await main.getByRole('link', { name: 'Export as CSV' }).click()
    const csv = await readDownload(downloading)
    assert.include(csv, '6E0-44352-00')

    await line.getByRole('button', { name: 'Remove' }).click()
    await main.getByText('No part in the list for this engine.').waitFor()
    assert.isNull(await BoatEngineRepairCartItem.find(item.id))
  })

  test('le chat IA retrouve la référence du catalogue et l’ajoute à la liste', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const calls = swapFakeAiProvider(
      JSON.stringify({
        type: 'part',
        partKey: 'lower-unit.impeller',
        message: 'That is the water pump impeller.',
      })
    )
    const user = await createAdminUser()
    const { boat, engine } = await seedYamahaEngine(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/engines/${engine.id}/spare-parts`)
    await page.waitForLoadState('networkidle')
    await mainButton(page, 'Find my reference with AI').click()
    await page.waitForURL('**/spare-parts/chat')
    await page.getByRole('main').getByRole('textbox').fill('the water pump impeller')
    await mainButton(page, 'Start the search').click()

    await page.getByText('That is the water pump impeller.').waitFor()
    // La référence vient de la base, jamais du modèle.
    await page.getByRole('main').getByText('6E0-44352-00').waitFor()
    assert.isAtLeast(calls.length, 1)
    assert.include(calls.at(-1)!.messages.at(-1)!.content, 'the water pump impeller')
    const conversation = await AiPartSearchConversation.findByOrFail('boatEngineId', engine.id)
    assert.equal(conversation.status, 'completed')
    assert.isNull(await BoatEngineRepairCartItem.findBy('boatEngineId', engine.id))

    await page
      .getByRole('main')
      .getByRole('button', { name: /^Add to (the |my )?(repair )?list/i })
      .click()
    await page.getByRole('main').getByRole('button', { name: /added/i }).waitFor()
    const item = await BoatEngineRepairCartItem.findByOrFail('boatEngineId', engine.id)
    assert.equal(item.partKey, 'lower-unit.impeller')
    assert.equal(item.reference, '6E0-44352-00')
  })
})
