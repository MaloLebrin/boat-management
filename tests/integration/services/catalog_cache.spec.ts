import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import EngineBrand from '#models/engine_brand'
import EngineModel from '#models/engine_model'
import EquipmentBrand from '#models/equipment_brand'
import EquipmentModel from '#models/equipment_model'
import SailLoft from '#models/sail_loft'
import EngineCatalogService from '#services/engine_catalog_service'
import EquipmentCatalogService from '#services/equipment_catalog_service'
import SailLoftService from '#services/sail_loft_service'
import { countQueries } from '#tests/utils/query_counter'

/**
 * La suite integration tourne dans une transaction globale : les lignes d'un
 * test restent visibles du suivant. Chaque jeu de données porte donc son
 * propre préfixe de slug.
 */
let seedCount = 0

async function seedEngines() {
  const prefix = `cache${++seedCount}`
  const volvo = await EngineBrand.create({
    slug: `${prefix}-volvo`,
    name: `${prefix} Volvo`,
    families: ['inboard_diesel'],
    isActive: true,
  })
  await EngineBrand.create({
    slug: `${prefix}-yamaha`,
    name: `${prefix} Yamaha`,
    families: ['outboard_thermal'],
    isActive: true,
  })
  await EngineModel.create({
    engineBrandId: volvo.id,
    slug: `${prefix}-d2-40`,
    name: `${prefix} D2-40`,
    family: 'inboard_diesel',
  })
  return { volvo, prefix }
}

/**
 * Les catalogues ne changent qu'au déploiement : leurs listes complètes sont
 * servies par le cache du process (#1063).
 */
test.group('Catalogue caches (integration)', () => {
  test('engine brands and models are read once, then served from memory', async ({ assert }) => {
    const { volvo } = await seedEngines()
    const service = await app.container.make(EngineCatalogService)

    const first = await service.formProps(volvo.id)
    const queries = await countQueries(async () => {
      assert.deepEqual(await service.formProps(volvo.id), first)
      await service.listBrands()
      await service.listModels({ brandId: volvo.id })
    })

    assert.equal(queries, 0)
    assert.lengthOf(first.engineCatalogModels, 1)
  })

  test('a search or a limit always reads the database', async ({ assert }) => {
    const { prefix } = await seedEngines()
    const service = await app.container.make(EngineCatalogService)
    await service.listBrands()

    const queries = await countQueries(async () => {
      const found = await service.listBrands({ q: `${prefix}-yam` })
      assert.deepEqual(
        found.map((brand) => brand.slug),
        [`${prefix}-yamaha`]
      )
      await service.listBrands({ limit: 1 })
    })

    assert.equal(queries, 2)
  })

  test('sorting by family does not reorder the cached list', async ({ assert }) => {
    const { prefix } = await seedEngines()
    const service = await app.container.make(EngineCatalogService)
    const slugs = (rows: { slug: string }[]) =>
      rows.map((row) => row.slug).filter((slug) => slug.startsWith(`${prefix}-`))

    const alphabetical = slugs(await service.listBrands())
    const byFamily = slugs(await service.listBrands({ family: 'outboard_thermal' }))

    assert.deepEqual(alphabetical, [`${prefix}-volvo`, `${prefix}-yamaha`])
    assert.deepEqual(byFamily, [`${prefix}-yamaha`, `${prefix}-volvo`])
    assert.deepEqual(slugs(await service.listBrands()), alphabetical)
  })

  test('a write through the models invalidates the engine catalogue', async ({ assert }) => {
    const { volvo, prefix } = await seedEngines()
    const service = await app.container.make(EngineCatalogService)
    await service.formProps(volvo.id)

    const model = await EngineModel.create({
      engineBrandId: volvo.id,
      slug: `${prefix}-d2-75`,
      name: `${prefix} D2-75`,
      family: 'inboard_diesel',
    })
    assert.lengthOf(await service.listModels({ brandId: volvo.id }), 2)

    await model.delete()
    assert.lengthOf(await service.listModels({ brandId: volvo.id }), 1)

    await volvo.merge({ name: `${prefix} Volvo Penta` }).save()
    const brands = await service.listBrands()
    assert.exists(brands.find((brand) => brand.name === `${prefix} Volvo Penta`))
  })

  test('equipment brands and models are cached and invalidated on write', async ({ assert }) => {
    const garmin = await EquipmentBrand.create({
      slug: 'cache-garmin',
      name: 'Cache Garmin',
      categories: ['navigation'],
      isActive: true,
    })
    await EquipmentModel.create({
      equipmentBrandId: garmin.id,
      slug: 'cache-gpsmap',
      name: 'Cache GPSMAP',
      category: 'navigation',
    })
    const service = await app.container.make(EquipmentCatalogService)

    const first = await service.formProps(garmin.id)
    const queries = await countQueries(() => service.formProps(garmin.id))
    assert.equal(queries, 0)
    assert.lengthOf(first.equipmentCatalogModels, 1)

    await EquipmentBrand.create({
      slug: 'cache-raymarine',
      name: 'Cache Raymarine',
      categories: ['navigation'],
      isActive: true,
    })
    const refreshed = await service.listBrands()
    assert.exists(refreshed.find((brand) => brand.slug === 'cache-raymarine'))
  })

  test('sail lofts are cached and invalidated on write', async ({ assert }) => {
    await SailLoft.create({ slug: 'cache-north', name: 'Cache North', isActive: true })
    const service = await app.container.make(SailLoftService)

    const first = await service.formProps()
    const queries = await countQueries(() => service.formProps())
    assert.equal(queries, 0)
    assert.exists(first.sailLofts.find((loft) => loft.slug === 'cache-north'))

    await SailLoft.create({ slug: 'cache-incidence', name: 'Cache Incidence', isActive: true })
    const refreshed = await service.listLofts()
    assert.exists(refreshed.find((loft) => loft.slug === 'cache-incidence'))
  })
})
