import i18nManager from '@adonisjs/i18n/services/main'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import EquipmentCatalogSeeder from '#database/seeders/equipment_catalog_seeder'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatGenericEquipmentFactory } from '#database/factories/boat_generic_equipment_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { PortFactory } from '#database/factories/port_factory'
import BoatBrand from '#models/boat_brand'
import BoatModel from '#models/boat_model'
import EngineBrand from '#models/engine_brand'
import EngineModel from '#models/engine_model'
import EnginePartReference from '#models/engine_part_reference'
import EquipmentBrand from '#models/equipment_brand'
import EquipmentModel from '#models/equipment_model'
import Pontoon from '#models/pontoon'
import type User from '#models/user'
import EngineCatalogService from '#services/engine_catalog_service'
import { ADMIN_CATALOG_ALIASES_MAX, ADMIN_CATALOGS_PER_PAGE } from '#shared/constants/admin_catalog'
import type { AdminActionsIndexProps } from '#shared/types/admin'
import {
  ADMIN_CATALOG_KINDS,
  type AdminCatalogFormProps,
  type AdminCatalogKind,
  type AdminCatalogRow,
  type AdminCatalogsIndexProps,
} from '#shared/types/admin_catalog'
import { createPlatformAdmin } from '#tests/functional/admin/impersonation_helpers'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/** Référentiels partagés au back-office plateforme (#1362). */

const PATH = '/admin/catalogs'

const flash = (key: string, params?: Record<string, string>) =>
  i18nManager.locale('en').t(`flash.admin.catalogs.${key}`, params)

async function engineCatalog() {
  const yamaha = await EngineBrand.create({
    slug: 'yamaha',
    name: 'Yamaha',
    families: ['outboard_thermal'],
    aliases: ['yam'],
    isActive: true,
  })
  const f150 = await EngineModel.create({
    engineBrandId: yamaha.id,
    slug: 'f150',
    name: 'F150',
    modelCode: '63P',
    family: 'outboard_thermal',
    powerHp: 150,
  })
  return { yamaha, f150 }
}

async function open(
  client: ApiClient,
  admin: User,
  kind: AdminCatalogKind,
  qs: Record<string, string | number> = {}
) {
  const response = await client.get(`${PATH}/${kind}`).qs(qs).loginAs(admin).withInertia()
  response.assertStatus(200)
  response.assertInertiaComponent('admin/catalogs/index')
  return response.inertiaProps as unknown as AdminCatalogsIndexProps
}

const names = (rows: AdminCatalogRow[]) => rows.map((row) => row.name)

function write(
  client: ApiClient,
  admin: User,
  method: 'post' | 'put',
  path: string,
  body: Record<string, unknown>
) {
  return client[method](`${PATH}/${path}`).loginAs(admin).json(body).withInertia().redirects(0)
}

const journal = () =>
  db.from('platform_admin_actions').select('action', 'target_type', 'target_id', 'metadata')

test.group('Admin — référentiels : accès (#1362)', (group) => {
  group.each.setup(() => truncateDb())

  test('404 pour un anonyme et pour un admin d’organisation, en lecture et en écriture', async ({
    client,
    assert,
  }) => {
    const { yamaha } = await engineCatalog()
    const orgAdmin = await createAdminUser('enterprise')
    const requests = [
      () => client.get(PATH),
      () => client.get(`${PATH}/engine-brands`),
      () => client.get(`${PATH}/engine-brands/create`),
      () => client.get(`${PATH}/engine-brands/${yamaha.id}/edit`),
      () => client.post(`${PATH}/engine-brands`).json({ name: 'Suzuki' }),
      () => client.put(`${PATH}/engine-brands/${yamaha.id}`).json({ name: 'Suzuki' }),
    ]
    for (const request of requests) {
      const anonymous = await request().redirects(0)
      anonymous.assertStatus(404)
      const refused = await request().loginAs(orgAdmin).redirects(0)
      refused.assertStatus(404)
    }
    await yamaha.refresh()
    assert.equal(yamaha.name, 'Yamaha')
    assert.lengthOf(await journal(), 0)
  })

  test('un référentiel inconnu et toute écriture sur un port rendent 404', async ({ client }) => {
    const admin = await createPlatformAdmin()
    const port = await PortFactory.with('organization').create()
    for (const request of [
      client.get(`${PATH}/sail-lofts`),
      client.get(`${PATH}/ports/create`),
      client.get(`${PATH}/ports/${port.id}/edit`),
      client.post(`${PATH}/ports`).json({ name: 'Brest' }),
      client.put(`${PATH}/ports/${port.id}`).json({ name: 'Brest' }),
    ]) {
      const response = await request.loginAs(admin).redirects(0)
      response.assertStatus(404)
    }
  })
})

test.group('Admin — référentiels : consultation (#1362)', (group) => {
  group.each.setup(() => truncateDb())

  test('chaque référentiel s’ouvre, vide comme rempli', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    for (const kind of ADMIN_CATALOG_KINDS) {
      const { entries } = await open(client, admin, kind)
      assert.lengthOf(entries.data, 0, kind)
    }

    const { f150 } = await engineCatalog()
    await EnginePartReference.create({
      engineModelId: f150.id,
      partKey: 'lower-unit.impeller',
      reference: '63P-44352-00',
      sourceLabel: 'Catalogue Yamaha',
    })
    const boatBrand = await BoatBrand.create({
      slug: 'beneteau',
      name: 'Bénéteau',
      categories: ['sailboat_monohull', 'trawler'],
      isActive: true,
    })
    await BoatModel.create({
      boatBrandId: boatBrand.id,
      slug: 'oceanis-46-1',
      name: 'Oceanis 46.1',
      category: 'sailboat_monohull',
    })
    const garmin = await EquipmentBrand.create({
      slug: 'garmin',
      name: 'Garmin',
      categories: ['navigation'],
      isActive: true,
    })
    await EquipmentModel.create({
      equipmentBrandId: garmin.id,
      slug: 'gpsmap-923',
      name: 'GPSMAP 923',
      category: 'navigation',
    })
    await PortFactory.merge({ name: 'Port-la-Forêt', city: 'Fouesnant', country: 'FR' })
      .with('organization', 1, (org) => org.merge({ name: 'Marina Sud' }))
      .create()

    const expected: Record<AdminCatalogKind, Partial<AdminCatalogRow>> = {
      'boat-brands': { name: 'Bénéteau', tags: ['sailboat_monohull', 'trawler'], parentId: null },
      'boat-models': { name: 'Oceanis 46.1', parentName: 'Bénéteau' },
      'engine-brands': { name: 'Yamaha', aliases: ['yam'], active: true, edited: false },
      'engine-models': { name: 'F150', parentName: 'Yamaha', detail: '63P' },
      'engine-part-references': {
        name: '63P-44352-00',
        parentName: 'Yamaha F150',
        tags: ['lower-unit.impeller'],
        detail: 'Catalogue Yamaha',
      },
      'equipment-brands': { name: 'Garmin' },
      'equipment-models': { name: 'GPSMAP 923', parentName: 'Garmin', tags: ['navigation'] },
      'ports': {
        name: 'Port-la-Forêt',
        parentName: 'Marina Sud',
        detail: 'Fouesnant',
        tags: ['FR'],
      },
    }
    for (const kind of ADMIN_CATALOG_KINDS) {
      const { entries } = await open(client, admin, kind)
      assert.lengthOf(entries.data, 1, kind)
      assert.containsSubset(entries.data[0], expected[kind])
    }
  })

  test('recherche par nom, slug, alias et code, filtres et pagination', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha } = await engineCatalog()
    const honda = await EngineBrand.create({
      slug: 'honda-marine',
      name: 'Honda',
      families: ['outboard_thermal'],
      isActive: false,
    })
    await EngineModel.createMany(
      Array.from({ length: ADMIN_CATALOGS_PER_PAGE }, (_, index) => ({
        engineBrandId: honda.id,
        slug: `bf${index}`,
        name: `BF${String(index).padStart(2, '0')}`,
        family: 'outboard_thermal' as const,
      }))
    )

    const brands = async (qs: Record<string, string>) => {
      const { entries } = await open(client, admin, 'engine-brands', qs)
      return names(entries.data)
    }
    assert.deepEqual(await brands({ q: 'YAM' }), ['Yamaha'])
    assert.deepEqual(await brands({ q: 'honda-mar' }), ['Honda'])
    assert.deepEqual(await brands({ q: '%' }), [])
    assert.deepEqual(await brands({ state: 'inactive' }), ['Honda'])
    assert.deepEqual(await brands({ state: 'edited' }), [])

    const byCode = await open(client, admin, 'engine-models', { q: '63p' })
    assert.deepEqual(names(byCode.entries.data), ['F150'])
    const fullName = await open(client, admin, 'engine-models', { q: 'yamaha f1' })
    assert.deepEqual(names(fullName.entries.data), ['F150'])

    const ofYamaha = await open(client, admin, 'engine-models', { parent: yamaha.id })
    assert.deepEqual(names(ofYamaha.entries.data), ['F150'])
    assert.deepEqual(
      ofYamaha.parents.map((parent) => parent.label),
      ['Honda', 'Yamaha']
    )

    const last = await open(client, admin, 'engine-models', { page: 99 })
    assert.equal(last.entries.meta.total, ADMIN_CATALOGS_PER_PAGE + 1)
    assert.equal(last.filters.page, 2)
    assert.deepEqual(names(last.entries.data), ['F150'])
  })
})

test.group('Admin — référentiels : utilisation (#1362)', (group) => {
  group.each.setup(() => truncateDb())

  test('moteurs rattachés et au texte identique, corbeille exclue', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { yamaha, f150 } = await engineCatalog()
    await EnginePartReference.create({
      engineModelId: f150.id,
      partKey: 'lower-unit.impeller',
      reference: '63P-44352-00',
      sourceLabel: 'Catalogue Yamaha',
    })
    const [first, second] = await BoatFactory.with('organization').createMany(2)
    const trashed = await BoatFactory.with('organization')
      .merge({ deletedAt: DateTime.now() })
      .create()
    const engine = (boatId: number, over: Record<string, unknown>) =>
      BoatEngineFactory.merge({ boatId, ...over }).create()

    // Rattaché : compté une fois, même si son texte correspond aussi.
    await engine(first.id, { engineModelId: f150.id, brand: 'Yamaha', model: 'F150' })
    await engine(first.id, { brand: 'YAMAHA', model: 'f-150' })
    await engine(second.id, { brand: 'Yam', model: '63P' })
    await engine(second.id, { brand: 'Yamaha', model: 'Autre' })
    await engine(second.id, { brand: 'Suzuki', model: 'F150' })
    await engine(trashed.id, { engineModelId: f150.id, brand: 'Yamaha', model: 'F150' })

    const usage = async (kind: AdminCatalogKind) => {
      const { entries } = await open(client, admin, kind)
      return entries.data[0].usage
    }
    assert.deepEqual(await usage('engine-brands'), { linked: 1, matched: 3, organizations: 2 })
    const model = { linked: 1, matched: 2, organizations: 2 }
    assert.deepEqual(await usage('engine-models'), model)
    assert.deepEqual(await usage('engine-part-references'), model)

    const response = await client
      .get(`${PATH}/engine-brands/${yamaha.id}/edit`)
      .loginAs(admin)
      .withInertia()
    const { entry } = response.inertiaProps as unknown as AdminCatalogFormProps
    assert.deepEqual(entry?.usage, { linked: 1, matched: 3, organizations: 2 })
  })

  test('une marque noyée dans la saisie compte comme dans les formulaires', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha } = await engineCatalog()
    await EquipmentBrand.create({
      slug: 'garmin',
      name: 'Garmin',
      categories: ['navigation'],
      isActive: true,
    })
    await BoatBrand.create({
      slug: 'zodiac',
      name: 'Zodiac',
      categories: ['rib'],
      isActive: true,
    })
    const boat = await BoatFactory.with('organization')
      .merge({ manufacturer: 'Zodiac Pro' })
      .create()
    await BoatEngineFactory.merge({
      boatId: boat.id,
      brand: 'Yamaha 150cv',
      model: 'F150',
    }).create()
    await BoatGenericEquipmentFactory.merge({ boatId: boat.id, brand: 'GPS Garmin' }).create()

    const resolved = await new EngineCatalogService().resolveBrand('Yamaha 150cv')
    assert.equal(resolved?.id, yamaha.id)

    const counted = { linked: 0, matched: 1, organizations: 1 }
    for (const kind of ['engine-brands', 'engine-models', 'equipment-brands'] as const) {
      const { entries } = await open(client, admin, kind)
      assert.deepEqual(entries.data[0].usage, counted, kind)
    }
    // Le catalogue de bateaux ne rapproche que la saisie entière.
    const boats = await open(client, admin, 'boat-brands')
    assert.equal(boats.entries.data[0].usage.matched, 0)
  })

  test('bateaux par leur texte, accents compris ; équipements ; ports', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const brand = await BoatBrand.create({
      slug: 'beneteau',
      name: 'Bénéteau',
      categories: ['sailboat_monohull'],
      isActive: true,
    })
    await BoatModel.create({
      boatBrandId: brand.id,
      slug: 'oceanis-46-1',
      name: 'Oceanis 46.1',
      category: 'sailboat_monohull',
    })
    const org = await OrganizationFactory.create()
    await BoatFactory.merge([
      { organizationId: org.id, manufacturer: 'BENETEAU', model: 'Océanis 46-1' },
      { organizationId: org.id, manufacturer: 'Bénéteau', model: 'First 27' },
      { organizationId: org.id, manufacturer: null, model: 'Oceanis 46.1' },
    ]).createMany(3)

    const garmin = await EquipmentBrand.create({
      slug: 'garmin',
      name: 'Garmin',
      categories: ['navigation'],
      isActive: true,
    })
    const gps = await EquipmentModel.create({
      equipmentBrandId: garmin.id,
      slug: 'gpsmap-923',
      name: 'GPSMAP 923',
      category: 'navigation',
    })
    await BoatGenericEquipmentFactory.merge({ equipmentModelId: gps.id, brand: 'Garmin' })
      .with('boat', 1, (boat) => boat.with('organization'))
      .create()

    const port = await PortFactory.with('organization').create()
    await Pontoon.create({ portId: port.id, name: 'A' })

    const usage = async (kind: AdminCatalogKind) => {
      const { entries } = await open(client, admin, kind)
      return entries.data[0].usage
    }
    assert.deepEqual(await usage('boat-brands'), { linked: 0, matched: 2, organizations: 1 })
    assert.deepEqual(await usage('boat-models'), { linked: 0, matched: 1, organizations: 1 })
    assert.deepEqual(await usage('equipment-brands'), { linked: 1, matched: 0, organizations: 1 })
    assert.deepEqual(await usage('equipment-models'), { linked: 1, matched: 0, organizations: 1 })
    assert.deepEqual(await usage('ports'), { linked: 1, matched: 0, organizations: 1 })
  })
})

test.group('Admin — référentiels : ajout (#1362)', (group) => {
  group.each.setup(() => truncateDb())

  test('ajoute une marque, un modèle et une référence, et les consigne', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()

    const brandResponse = await write(client, admin, 'post', 'engine-brands', {
      name: '  Moteurs Baudouin ',
      country: 'FR',
      families: ['inboard_diesel'],
      aliases: ['Baudouin'],
      isActive: true,
    })
    assert.equal(
      brandResponse.flashMessages().success,
      flash('created', { name: 'Moteurs Baudouin' })
    )
    brandResponse.assertHeader('location', `${PATH}/engine-brands?q=Moteurs%20Baudouin`)
    const brand = await EngineBrand.findByOrFail('slug', 'moteurs-baudouin')
    assert.deepEqual(brand.aliases, ['Baudouin'])
    assert.isNotNull(brand.adminEditedAt)

    await write(client, admin, 'post', 'engine-models', {
      parentId: brand.id,
      name: '6 W126M',
      family: 'inboard_diesel',
      powerHp: 450.5,
      fuel: 'diesel',
      modelCode: null,
      productionStartYear: 2010,
      productionEndYear: null,
      aliases: [],
    })
    const model = await EngineModel.findByOrFail('slug', '6-w126m')
    assert.equal(model.engineBrandId, brand.id)
    assert.equal(model.powerHp, 450.5)
    assert.isNull(model.aliases)

    await write(client, admin, 'post', 'engine-part-references', {
      parentId: model.id,
      partKey: 'lower-unit.impeller',
      reference: 'B-123',
      sourceLabel: 'Notice 2024',
      sourceUrl: 'https://example.com/notice',
      verifiedAt: '2026-05-04',
    })
    const reference = await EnginePartReference.findByOrFail('reference', 'B-123')
    assert.equal(reference.engineModelId, model.id)
    assert.equal(reference.verifiedAt?.toISODate(), '2026-05-04')

    const actions = await journal()
    assert.deepEqual(
      actions.map((row) => [row.action, row.target_type, row.target_id, row.metadata.catalog]),
      [
        ['catalogEntryCreated', 'catalogEntry', String(brand.id), 'engine-brands'],
        ['catalogEntryCreated', 'catalogEntry', String(model.id), 'engine-models'],
        ['catalogEntryCreated', 'catalogEntry', String(reference.id), 'engine-part-references'],
      ]
    )
  })

  test('refuse un doublon, un parent absent, un nom sans slug et une période inversée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha, f150 } = await engineCatalog()
    await EnginePartReference.create({
      engineModelId: f150.id,
      partKey: 'lower-unit.impeller',
      reference: 'A-1',
      sourceLabel: 'Notice',
    })
    const brand = { families: ['outboard_thermal'], isActive: true }
    const model = { parentId: yamaha.id, family: 'outboard_thermal' }
    const refusals: Array<[string, Record<string, unknown>, string]> = [
      ['engine-brands', { ...brand, name: 'YAMAHA' }, flash('duplicate', { name: 'Yamaha' })],
      ['engine-brands', { ...brand, name: 'Yam' }, flash('duplicate', { name: 'Yamaha' })],
      [
        'engine-brands',
        { ...brand, name: 'Autre', aliases: ['yamaha'] },
        flash('duplicate', { name: 'Yamaha' }),
      ],
      ['engine-brands', { ...brand, name: '★★' }, flash('invalidName')],
      ['engine-models', { ...model, name: 'F-150' }, flash('duplicate', { name: 'F150' })],
      ['engine-models', { ...model, parentId: 999_999, name: 'F200' }, flash('parentNotFound')],
      [
        'engine-models',
        { ...model, name: 'F200', productionStartYear: 2010, productionEndYear: 2001 },
        flash('invalidPeriod'),
      ],
      [
        'engine-part-references',
        {
          parentId: f150.id,
          partKey: 'lower-unit.impeller',
          reference: 'A-2',
          sourceLabel: 'Autre',
        },
        flash('duplicate', { name: 'A-2' }),
      ],
    ]
    for (const [kind, body, message] of refusals) {
      const response = await write(client, admin, 'post', kind, body)
      assert.equal(response.flashMessages().error, message, JSON.stringify(body))
    }
    assert.lengthOf(await EngineBrand.query().select('id'), 1)
    assert.lengthOf(await EngineModel.query().select('id'), 1)
    assert.lengthOf(await EnginePartReference.query().select('id'), 1)
    assert.lengthOf(await journal(), 0)
  })

  test('une référence s’ajoute et se corrige sans date de vérification', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { f150 } = await engineCatalog()
    const values = { reference: 'A-1', sourceLabel: 'Notice', sourceUrl: null, verifiedAt: null }

    const created = await write(client, admin, 'post', 'engine-part-references', {
      ...values,
      parentId: f150.id,
      partKey: 'lower-unit.impeller',
    })
    assert.equal(created.flashMessages().success, flash('created', { name: 'A-1' }))
    const reference = await EnginePartReference.findByOrFail('reference', 'A-1')
    assert.isNull(reference.verifiedAt)

    const path = `engine-part-references/${reference.id}`
    const dated = await write(client, admin, 'put', path, { ...values, verifiedAt: '2026-05-04' })
    assert.equal(dated.flashMessages().success, flash('updated'))
    const emptied = await write(client, admin, 'put', path, { ...values, reference: 'A-2' })
    assert.equal(emptied.flashMessages().success, flash('updated'))
    await reference.refresh()
    assert.equal(reference.reference, 'A-2')
    assert.isNull(reference.verifiedAt)
  })

  test('deux ajouts simultanés du même nom n’en gardent qu’un', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    // Slugs différents : aucun index unique ne les départage.
    await Promise.all(
      ['Sea-Doo', 'Seadoo', 'Sea Doo', 'SEADOO'].map((name) =>
        write(client, admin, 'post', 'engine-brands', { name, families: ['jet'], isActive: true })
      )
    )
    assert.lengthOf(await EngineBrand.query().select('id'), 1)
    assert.lengthOf(await journal(), 1)
  })

  test('le même modèle existe chez deux marques', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await engineCatalog()
    const other = await EngineBrand.create({
      slug: 'suzuki',
      name: 'Suzuki',
      families: ['outboard_thermal'],
      isActive: true,
    })
    await write(client, admin, 'post', 'engine-models', {
      parentId: other.id,
      name: 'F150',
      family: 'outboard_thermal',
    })
    assert.lengthOf(await EngineModel.query().where('name', 'F150').select('id'), 2)
  })

  test('valide la forme : source obligatoire, lien http, vocabulaires, bornes', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha, f150 } = await engineCatalog()
    const reference = {
      parentId: f150.id,
      partKey: 'lower-unit.impeller',
      reference: 'A-1',
      sourceLabel: 'Notice',
    }
    const invalid: Array<[string, Record<string, unknown>, string]> = [
      ['engine-part-references', { ...reference, sourceLabel: null }, 'sourceLabel'],
      ['engine-part-references', { ...reference, partKey: 'nope' }, 'partKey'],
      ['engine-part-references', { ...reference, sourceUrl: 'javascript:alert(1)' }, 'sourceUrl'],
      ['engine-part-references', { ...reference, verifiedAt: '2999-01-01' }, 'verifiedAt'],
      ['engine-brands', { name: 'X1', families: [], isActive: true }, 'families'],
      ['engine-brands', { name: 'X1', families: ['nope'], isActive: true }, 'families.0'],
      [
        'engine-brands',
        { name: 'X1', families: ['jet'], isActive: true, country: 'ZZ' },
        'country',
      ],
      [
        'engine-models',
        { parentId: yamaha.id, name: 'X1', family: 'jet', cylinders: 'six' },
        'cylinders',
      ],
      ['engine-models', { name: 'X1', family: 'jet' }, 'parentId'],
    ]
    for (const [kind, body, field] of invalid) {
      const response = await write(client, admin, 'post', kind, body)
      // `families.0` est une clé, pas un chemin : `assert.property` la découperait.
      assert.include(
        Object.keys(response.flashMessages().inputErrorsBag),
        field,
        `${kind} ${JSON.stringify(body)}`
      )
    }
    assert.lengthOf(await journal(), 0)
  })
})

test.group('Admin — référentiels : correction (#1362)', (group) => {
  group.each.setup(() => truncateDb())

  test('renommer garde l’ancien nom en alias, le slug, et vide le cache', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha } = await engineCatalog()
    const service = new EngineCatalogService()
    const listed = async () => {
      const brands = await service.listBrands()
      return brands.map((brand) => brand.name)
    }
    assert.deepEqual(await listed(), ['Yamaha'])

    const response = await write(client, admin, 'put', `engine-brands/${yamaha.id}`, {
      name: 'Marine Motors',
      country: 'JP',
      families: ['outboard_thermal'],
      aliases: ['yam'],
      isActive: true,
      slug: 'pirate',
    })
    assert.equal(response.flashMessages().success, flash('updated'))
    await yamaha.refresh()
    assert.equal(yamaha.name, 'Marine Motors')
    assert.equal(yamaha.slug, 'yamaha')
    assert.deepEqual(yamaha.aliases, ['yam', 'Yamaha'])
    assert.isNotNull(yamaha.adminEditedAt)
    assert.deepEqual(await listed(), ['Marine Motors'])
    const resolved = await service.resolveBrand('YAMAHA')
    assert.equal(resolved?.id, yamaha.id)

    const [action] = await journal()
    assert.deepEqual(action.metadata, {
      before: 'Yamaha',
      after: 'Marine Motors',
      catalog: 'engine-brands',
      fields: ['name', 'country', 'aliases'],
    })

    const page = await client.get('/admin/actions').loginAs(admin).withInertia()
    const { actions } = page.inertiaProps as unknown as AdminActionsIndexProps
    assert.equal(actions.data[0].targetLabel, 'Engine brands · Marine Motors')
  })

  test('un renommage ne dépasse pas la limite d’alias', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { yamaha } = await engineCatalog()
    const rename = (count: number) =>
      write(client, admin, 'put', `engine-brands/${yamaha.id}`, {
        name: 'Marine Motors',
        families: ['outboard_thermal'],
        aliases: Array.from({ length: count }, (_, index) => `alias ${index}`),
        isActive: true,
      })

    const refused = await rename(ADMIN_CATALOG_ALIASES_MAX)
    const max = String(ADMIN_CATALOG_ALIASES_MAX)
    assert.equal(refused.flashMessages().error, flash('tooManyAliases', { max }))
    await yamaha.refresh()
    assert.equal(yamaha.name, 'Yamaha')

    await rename(ADMIN_CATALOG_ALIASES_MAX - 1)
    await yamaha.refresh()
    assert.lengthOf(yamaha.aliases!, ADMIN_CATALOG_ALIASES_MAX)
    assert.include(yamaha.aliases!, 'Yamaha')
  })

  test('l’ordre des catégories et des alias n’est pas une correction', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const brand = await EngineBrand.create({
      slug: 'honda',
      name: 'Honda',
      families: ['outboard_thermal', 'generator'],
      aliases: ['hm', 'honda marine'],
      isActive: true,
    })
    const response = await write(client, admin, 'put', `engine-brands/${brand.id}`, {
      name: 'Honda',
      families: ['generator', 'outboard_thermal'],
      aliases: ['honda marine', 'hm'],
      isActive: true,
    })
    assert.equal(response.flashMessages().error, flash('unchanged'))
    await brand.refresh()
    assert.isNull(brand.adminEditedAt)
  })

  test('désactiver une marque la retire des formulaires', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { yamaha } = await engineCatalog()
    await write(client, admin, 'put', `engine-brands/${yamaha.id}`, {
      name: 'Yamaha',
      families: ['outboard_thermal'],
      isActive: false,
    })
    assert.lengthOf(await new EngineCatalogService().listBrands(), 0)
  })

  test('le formulaire rend des valeurs qui, renvoyées telles quelles, ne changent rien', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha, f150 } = await engineCatalog()
    const boatBrand = await BoatBrand.create({
      slug: 'jeanneau',
      name: 'Jeanneau',
      categories: ['fishing'],
      isActive: true,
    })
    const boatModel = await BoatModel.create({
      boatBrandId: boatBrand.id,
      slug: 'merry-fisher-795',
      name: 'Merry Fisher 795',
      category: 'fishing',
      lengthM: 7.43,
    })
    const reference = await EnginePartReference.create({
      engineModelId: f150.id,
      partKey: 'lower-unit.impeller',
      reference: 'A-1',
      sourceLabel: 'Notice',
      verifiedAt: DateTime.fromISO('2026-05-04'),
    })
    for (const path of [
      `engine-brands/${yamaha.id}`,
      `engine-models/${f150.id}`,
      `boat-models/${boatModel.id}`,
      `engine-part-references/${reference.id}`,
    ]) {
      const page = await client.get(`${PATH}/${path}/edit`).loginAs(admin).withInertia()
      page.assertInertiaComponent('admin/catalogs/form')
      const { entry } = page.inertiaProps as unknown as AdminCatalogFormProps
      const response = await write(client, admin, 'put', path, entry!.values)
      assert.equal(response.flashMessages().error, flash('unchanged'), path)
    }
    await f150.refresh()
    assert.isNull(f150.adminEditedAt)
    assert.lengthOf(await journal(), 0)
  })

  test('refuse un nom déjà pris, une entrée absente et un parent envoyé en douce', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha, f150 } = await engineCatalog()
    const honda = await EngineBrand.create({
      slug: 'honda',
      name: 'Honda',
      families: ['outboard_thermal'],
      isActive: true,
    })
    const taken = await write(client, admin, 'put', `engine-brands/${honda.id}`, {
      name: 'Yamaha',
      families: ['outboard_thermal'],
      isActive: true,
    })
    assert.equal(taken.flashMessages().error, flash('duplicate', { name: 'Yamaha' }))

    for (const id of ['999999', '99999999999']) {
      const missing = await write(client, admin, 'put', `engine-brands/${id}`, {
        name: 'Suzuki',
        families: ['outboard_thermal'],
        isActive: true,
      })
      assert.equal(missing.flashMessages().error, flash('notFound'))
      missing.assertHeader('location', PATH)
      const page = await client.get(`${PATH}/engine-brands/${id}/edit`).loginAs(admin).redirects(0)
      page.assertHeader('location', PATH)
    }

    await write(client, admin, 'put', `engine-models/${f150.id}`, {
      name: 'F150 XCA',
      family: 'outboard_thermal',
      parentId: honda.id,
      engineBrandId: honda.id,
    })
    await f150.refresh()
    assert.equal(f150.name, 'F150 XCA')
    assert.equal(f150.engineBrandId, yamaha.id)
  })

  test('un doublon déjà en base ne bloque pas une correction sans rapport', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { yamaha } = await engineCatalog()
    const twin = await EngineBrand.create({
      slug: 'yamaha-2',
      name: 'YAMAHA',
      families: ['outboard_thermal'],
      isActive: true,
    })
    await write(client, admin, 'put', `engine-brands/${twin.id}`, {
      name: 'YAMAHA',
      country: 'JP',
      families: ['outboard_thermal'],
      isActive: true,
    })
    await twin.refresh()
    assert.equal(twin.country, 'JP')
    assert.notEqual(twin.id, yamaha.id)
  })
})

test.group('Admin — référentiels : seeders (#1362)', (group) => {
  group.each.setup(() => truncateDb())

  test('un seeder rejoué garde les corrections et les ajouts, et met le reste à jour', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const seed = () => new EquipmentCatalogSeeder(db.connection()).run()
    await seed()

    const [corrected, stale] = await EquipmentBrand.query().orderBy('id').limit(2)
    const staleName = stale.name
    await stale.merge({ name: 'Nom périmé' }).save()
    await write(client, admin, 'put', `equipment-brands/${corrected.id}`, {
      name: 'Nom corrigé',
      categories: corrected.categories,
      isActive: true,
    })
    await write(client, admin, 'post', 'equipment-brands', {
      name: 'Marque ajoutée',
      categories: ['navigation'],
      isActive: true,
    })
    const before = await EquipmentBrand.query().select('id')

    await seed()

    await Promise.all([corrected.refresh(), stale.refresh()])
    assert.equal(corrected.name, 'Nom corrigé')
    assert.equal(stale.name, staleName)
    assert.isNull(stale.adminEditedAt)
    assert.lengthOf(await EquipmentBrand.query().select('id'), before.length)
    assert.isNotNull(await EquipmentBrand.findBy('slug', 'marque-ajoutee'))
  })
})
