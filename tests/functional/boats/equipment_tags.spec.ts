import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import { countQueries } from '#tests/utils/query_counter'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatBatteryFactory } from '#database/factories/boat_battery_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatGenericEquipmentFactory } from '#database/factories/boat_generic_equipment_factory'
import { BoatInstrumentSourceFactory } from '#database/factories/boat_instrument_source_factory'
import { BoatRigFactory } from '#database/factories/boat_rig_factory'
import { BoatSafetyEquipmentFactory } from '#database/factories/boat_safety_equipment_factory'
import { BoatSailFactory } from '#database/factories/boat_sail_factory'
import { BoatTankFactory } from '#database/factories/boat_tank_factory'
import type Boat from '#models/boat'
import BoatBattery from '#models/boat_battery'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import BoatInstrumentDevice from '#models/boat_instrument_device'
import BoatRig from '#models/boat_rig'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatSail from '#models/boat_sail'
import BoatTank from '#models/boat_tank'
import Tag from '#models/tag'
import Tagging from '#models/tagging'
import type User from '#models/user'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { TAGGABLE_COLUMNS, TAGS_PER_ORGANIZATION_LIMIT } from '#shared/constants/tags'
import { normalizeTagName } from '#shared/helpers/tag'
import type { BoatBatteryRow, BoatTankRow } from '#shared/types/boat'
import type { BoatShowDetail } from '#shared/types/boat_show'
import type { InstrumentInventoryProps } from '#shared/types/instruments'
import type { TaggableEntity, TagSummary } from '#shared/types/tag'
import { createAdminUser, createMechanicUser, createMemberUser } from '#tests/functional/helpers'

/**
 * Tags des équipements (#1329) : saisie, pastilles, droits, cycle de vie et flag
 * `tags` coupé, pour chacune des sept entités du lot.
 */

interface EquipmentCase {
  label: string
  entity: TaggableEntity
  /** Corps minimal accepté par le formulaire. */
  body: Record<string, unknown>
  /** Segment d'URL de création ; celui de modification ajoute l'identifiant. */
  path: string
  /** Le gréement est unique : une seule route `PUT`, sans identifiant. */
  upsert?: boolean
  /** Création et modification partagent la même fiche ? Absent : pas de fiche. */
  showProp?: 'item' | 'sail' | 'rig'
  create: (boat: Boat) => Promise<{ id: number }>
  last: () => Promise<{ id: number }>
  count: () => Promise<number>
}

async function total(query: Promise<unknown[]>) {
  const rows = await query
  return rows.length
}

const CASES: EquipmentCase[] = [
  {
    label: 'équipement générique',
    entity: 'boatGenericEquipment',
    body: { category: 'navigation', name: 'Traceur' },
    path: 'generic-equipment',
    showProp: 'item',
    create: (boat) => BoatGenericEquipmentFactory.merge({ boatId: boat.id }).create(),
    last: () => BoatGenericEquipment.query().orderBy('id', 'desc').firstOrFail(),
    count: () => total(BoatGenericEquipment.all()),
  },
  {
    label: 'voile',
    entity: 'boatSail',
    body: { sailType: 'genoa' },
    path: 'sails',
    showProp: 'sail',
    create: (boat) => BoatSailFactory.merge({ boatId: boat.id }).create(),
    last: () => BoatSail.query().orderBy('id', 'desc').firstOrFail(),
    count: () => total(BoatSail.all()),
  },
  {
    label: 'batterie',
    entity: 'boatBattery',
    body: { name: 'Servitude' },
    path: 'batteries',
    create: (boat) => BoatBatteryFactory.merge({ boatId: boat.id }).create(),
    last: () => BoatBattery.query().orderBy('id', 'desc').firstOrFail(),
    count: () => total(BoatBattery.all()),
  },
  {
    label: 'équipement de sécurité',
    entity: 'boatSafetyEquipment',
    body: { equipmentType: 'life_jacket' },
    path: 'safety-equipment',
    showProp: 'item',
    create: (boat) => BoatSafetyEquipmentFactory.merge({ boatId: boat.id }).create(),
    last: () => BoatSafetyEquipment.query().orderBy('id', 'desc').firstOrFail(),
    count: () => total(BoatSafetyEquipment.all()),
  },
  {
    label: 'réservoir',
    entity: 'boatTank',
    body: { name: 'Gazole', type: 'fuel' },
    path: 'tanks',
    create: (boat) => BoatTankFactory.merge({ boatId: boat.id }).create(),
    last: () => BoatTank.query().orderBy('id', 'desc').firstOrFail(),
    count: () => total(BoatTank.all()),
  },
  {
    label: 'gréement',
    entity: 'boatRig',
    body: { rigType: 'sloop' },
    path: 'rig',
    upsert: true,
    showProp: 'rig',
    create: (boat) => BoatRigFactory.merge({ boatId: boat.id }).create(),
    last: () => BoatRig.query().orderBy('id', 'desc').firstOrFail(),
    count: () => total(BoatRig.all()),
  },
]

async function seed() {
  const user = await createAdminUser()
  const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
  return { user, boat }
}

async function createDevice(boat: Boat, deviceId = 'dev-1') {
  const source = await BoatInstrumentSourceFactory.merge({
    boatId: boat.id,
    organizationId: boat.organizationId,
  }).create()
  const now = DateTime.now()
  return BoatInstrumentDevice.create({
    sourceId: source.id,
    deviceId,
    label: 'Moniteur',
    bus: 'n2k',
    paths: [],
    firstSeenAt: now,
    lastSeenAt: now,
  })
}

async function tag(user: User, name: string, color: Tag['color'] = 'sky') {
  return Tag.create({
    organizationId: user.organizationId!,
    name,
    normalizedName: normalizeTagName(name),
    color,
  })
}

async function namesOn(entity: TaggableEntity, id: number) {
  const rows = await Tagging.query().where(TAGGABLE_COLUMNS[entity], id).preload('tag')
  return rows.map((row) => row.tag.name).sort()
}

async function link(tagId: number, entity: TaggableEntity, id: number) {
  await Tagging.query().knexQuery.insert({
    tag_id: tagId,
    [TAGGABLE_COLUMNS[entity]]: id,
    created_at: new Date(),
  })
}

async function disableTags(user: User) {
  await new FeatureFlagService(new PlatformAdminActionService()).setGlobal('tags', false, {
    userId: user.id,
    ipAddress: null,
  })
}

const updateUrl = (entry: EquipmentCase, boat: Boat, id: number) =>
  `/boats/${boat.id}/${entry.path}${entry.upsert ? '' : `/${id}`}`

for (const entry of CASES) {
  test.group(`Tags — ${entry.label} (#1329)`, (group) => {
    group.each.setup(() => truncateDb())

    test('un member tague à la création : nom connu repris, nom inconnu créé', async ({
      client,
      assert,
    }) => {
      const { user, boat } = await seed()
      const member = await createMemberUser(user.organizationId!)
      await tag(user, 'Hivernage')

      const url = `/boats/${boat.id}/${entry.path}`
      const request = entry.upsert ? client.put(url) : client.post(url)
      await request
        .loginAs(member)
        .json({ ...entry.body, tags: ['hivernage', 'Urgent'] })
        .redirects(0)

      const created = await entry.last()
      assert.deepEqual(await namesOn(entry.entity, created.id), ['Hivernage', 'Urgent'])
      assert.lengthOf(await Tag.all(), 2)
    })

    test('modifier remplace ; absent, rien ne change ; vide, tout est retiré', async ({
      client,
      assert,
    }) => {
      const { user, boat } = await seed()
      const { id } = await entry.create(boat)
      const put = (body: Record<string, unknown>) =>
        client
          .put(updateUrl(entry, boat, id))
          .loginAs(user)
          .json({ ...entry.body, ...body })
          .redirects(0)

      await put({ tags: ['Garantie', 'Urgent'] })
      await put({ tags: ['Urgent', 'Atelier'] })
      assert.deepEqual(await namesOn(entry.entity, id), ['Atelier', 'Urgent'])
      await put({})
      assert.deepEqual(await namesOn(entry.entity, id), ['Atelier', 'Urgent'])
      // Ce qu'envoie un `<Form>` sans tag : une chaîne vide.
      await put({ tags: '' })
      assert.deepEqual(await namesOn(entry.entity, id), [])
      assert.lengthOf(await Tag.all(), 3)
    })

    test('catalogue plein : ni l’objet ni ses tags ne sont enregistrés', async ({
      client,
      assert,
    }) => {
      const { user, boat } = await seed()
      await Tag.createMany(
        Array.from({ length: TAGS_PER_ORGANIZATION_LIMIT }, (_, i) => ({
          organizationId: user.organizationId!,
          name: `Tag ${i}`,
          normalizedName: `tag ${i}`,
          color: 'sky' as const,
        }))
      )
      const url = `/boats/${boat.id}/${entry.path}`
      const request = entry.upsert ? client.put(url) : client.post(url)
      const response = await request
        .loginAs(user)
        .json({ ...entry.body, tags: ['Inédit'] })
        .redirects(0)

      assert.exists(response.flashMessages().error)
      assert.equal(await entry.count(), 0)
    })

    test('ni un mécanicien, ni un autre bateau, ni une autre organisation', async ({
      client,
      assert,
    }) => {
      const { user, boat } = await seed()
      const { id } = await entry.create(boat)
      const mechanic = await createMechanicUser(user.organizationId!)
      const stranger = await createAdminUser()
      const put = (as: User, url: string) =>
        client
          .put(url)
          .loginAs(as)
          .json({ ...entry.body, tags: ['Urgent'] })
          .redirects(0)

      await put(mechanic, updateUrl(entry, boat, id))
      await put(stranger, updateUrl(entry, boat, id))
      if (!entry.upsert) {
        const other = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
        await put(user, updateUrl(entry, other, id))
      }

      assert.lengthOf(await Tagging.all(), 0)
      assert.lengthOf(await Tag.all(), 0)
    })

    test('supprimer l’équipement supprime ses liens, pas les tags', async ({ client, assert }) => {
      const { user, boat } = await seed()
      const { id } = await entry.create(boat)
      const urgent = await tag(user, 'Urgent')
      await link(urgent.id, entry.entity, id)

      await client
        .delete(updateUrl(entry, boat, id))
        .loginAs(user)
        .redirects(0)

      assert.equal(await entry.count(), 0)
      assert.lengthOf(await Tagging.all(), 0)
      assert.isNotNull(await Tag.find(urgent.id))
    })

    test('flag coupé : la saisie est ignorée', async ({ client, assert }) => {
      const { user, boat } = await seed()
      const { id } = await entry.create(boat)
      const urgent = await tag(user, 'Urgent')
      await link(urgent.id, entry.entity, id)
      await disableTags(user)

      for (const tags of [['Autre'], '']) {
        await client
          .put(updateUrl(entry, boat, id))
          .loginAs(user)
          .json({ ...entry.body, tags })
          .redirects(0)
      }

      assert.deepEqual(await namesOn(entry.entity, id), ['Urgent'])
      assert.lengthOf(await Tag.all(), 1)
    })

    if (entry.showProp) {
      test('la fiche porte les tags, sauf flag coupé', async ({ client, assert }) => {
        const { user, boat } = await seed()
        const { id } = await entry.create(boat)
        const urgent = await tag(user, 'Urgent', 'coral')
        await link(urgent.id, entry.entity, id)
        const tagsOf = async () => {
          const response = await client
            .get(updateUrl(entry, boat, id))
            .loginAs(user)
            .withInertia()
          response.assertStatus(200)
          const props = response.inertiaProps as Record<string, { tags: TagSummary[] }>
          return props[entry.showProp!]!.tags
        }

        assert.deepEqual(await tagsOf(), [{ id: urgent.id, name: 'Urgent', color: 'coral' }])
        await disableTags(user)
        assert.deepEqual(await tagsOf(), [])
      })
    }
  })
}

test.group('Tags — appareils d’instruments (#1329)', (group) => {
  group.each.setup(() => truncateDb())

  const url = (boat: Boat, id: number) => `/boats/${boat.id}/instrument-devices/${id}/tags`

  test('un member modifie les tags, et rien d’autre', async ({ client, assert }) => {
    const { user, boat } = await seed()
    const member = await createMemberUser(user.organizationId!)
    const device = await createDevice(boat)
    const patch = (body: Record<string, unknown>) =>
      client
        .patch(url(boat, device.id))
        .loginAs(member)
        .header('referer', `/boats/${boat.id}`)
        .json(body)
        .redirects(0)

    const saved = await patch({ tags: ['Urgent'], label: 'Pirate' })
    saved.assertStatus(302)
    assert.exists(saved.flashMessages().success)
    assert.deepEqual(await namesOn('boatInstrumentDevice', device.id), ['Urgent'])
    await device.refresh()
    assert.equal(device.label, 'Moniteur')

    // Champ absent : refusé, les tags restent.
    await patch({})
    assert.deepEqual(await namesOn('boatInstrumentDevice', device.id), ['Urgent'])
    await patch({ tags: [] })
    assert.deepEqual(await namesOn('boatInstrumentDevice', device.id), [])
  })

  test('refusé : autre bateau, autre organisation, mécanicien, plan Starter, flag coupé', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await seed()
    const device = await createDevice(boat)
    const other = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const patch = (as: User, target: Boat) =>
      client
        .patch(url(target, device.id))
        .loginAs(as)
        .header('referer', `/boats/${target.id}`)
        .json({ tags: ['Urgent'] })
        .redirects(0)

    const wrongBoat = await patch(user, other)
    wrongBoat.assertFlashMessage('error', 'This device no longer exists.')
    await patch(await createAdminUser(), boat)
    await patch(await createMechanicUser(user.organizationId!), boat)

    await user.load('organization')
    const plan = user.organization.plan
    await user.organization.merge({ plan: 'starter' }).save()
    const starter = await patch(user, boat)
    starter.assertHeader('location', '/settings/billing')
    await user.organization.merge({ plan }).save()

    await disableTags(user)
    const disabled = await patch(user, boat)
    assert.exists(disabled.flashMessages().error)

    assert.lengthOf(await Tagging.all(), 0)
    assert.lengthOf(await Tag.all(), 0)
  })

  test('l’inventaire porte les tags, sauf flag coupé', async ({ client, assert }) => {
    const { user, boat } = await seed()
    const device = await createDevice(boat)
    const urgent = await tag(user, 'Urgent')
    await link(urgent.id, 'boatInstrumentDevice', device.id)
    const tagsOf = async () => {
      const response = await client
        .get(`/boats/${boat.id}`)
        .loginAs(user)
        .withInertiaPartialReload('boats/show', ['inventory'])
      const { inventory } = response.inertiaProps as { inventory: InstrumentInventoryProps }
      return inventory.devices[0]!.tags.map((row) => row.name)
    }

    assert.deepEqual(await tagsOf(), ['Urgent'])
    await disableTags(user)
    assert.deepEqual(await tagsOf(), [])
  })
})

test.group('Tags — fiche bateau et catalogue (#1329)', (group) => {
  group.each.setup(() => truncateDb())

  interface ShowProps {
    boat: BoatShowDetail
    batteries: BoatBatteryRow[]
    tanks: BoatTankRow[]
  }

  async function show(
    client: Parameters<Parameters<typeof test>[1]>[0]['client'],
    u: User,
    b: Boat
  ) {
    const response = await client.get(`/boats/${b.id}`).loginAs(u).withInertia()
    response.assertStatus(200)
    return response.inertiaProps as unknown as ShowProps
  }

  test('chaque carte porte ses tags, moteurs compris ; flag coupé, aucune', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await seed()
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()
    const engineTag = await tag(user, 'boatEngine')
    await link(engineTag.id, 'boatEngine', engine.id)
    for (const entry of CASES) {
      const created = await entry.create(boat)
      const entityTag = await tag(user, entry.entity)
      await link(entityTag.id, entry.entity, created.id)
    }
    const read = async () => {
      const { boat: b, batteries, tanks } = await show(client, user, boat)
      const rows = [
        b.engines[0]!,
        b.genericEquipment[0]!,
        b.sails[0]!,
        batteries[0]!,
        b.safetyEquipment[0]!,
        tanks[0]!,
        b.rig!,
      ]
      return rows.map((row) => row.tags.map((summary) => summary.name))
    }

    assert.deepEqual(await read(), [['boatEngine'], ...CASES.map((entry) => [entry.entity])])
    await disableTags(user)
    assert.deepEqual(await read(), [[], ...CASES.map(() => [])])
  })

  test('le nombre de requêtes ne dépend pas du nombre d’équipements', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await seed()
    for (const entry of CASES) await entry.create(boat)
    const visit = () => show(client, user, boat)
    await visit() // réchauffe les caches de process
    const one = await countQueries(visit)

    await BoatSailFactory.merge({ boatId: boat.id }).createMany(5)
    await BoatGenericEquipmentFactory.merge({ boatId: boat.id }).createMany(5)
    await BoatTankFactory.merge({ boatId: boat.id }).createMany(3)

    assert.equal(await countQueries(visit), one)
    // Une par entité présente, sans moteur sur ce bateau.
    assert.equal(await countQueries(visit, { table: 'taggings' }), CASES.length)
  })

  test('Réglages → Tags compte les sept entités', async ({ client, assert }) => {
    const { user, boat } = await seed()
    const urgent = await tag(user, 'Urgent')
    for (const entry of CASES) {
      const created = await entry.create(boat)
      await link(urgent.id, entry.entity, created.id)
    }
    const device = await createDevice(boat)
    await link(urgent.id, 'boatInstrumentDevice', device.id)

    const response = await client.get('/settings/tags').loginAs(user).withInertia()

    const rows = response.inertiaProps.tags as { usageCount: number }[]
    assert.equal(rows[0]!.usageCount, 7)
  })

  test('les formulaires d’édition voile et gréement portent tags et catalogue', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await seed()
    const sail = await BoatSailFactory.merge({ boatId: boat.id }).create()
    const rig = await BoatRigFactory.merge({ boatId: boat.id }).create()
    const urgent = await tag(user, 'Urgent')
    await link(urgent.id, 'boatSail', sail.id)
    await link(urgent.id, 'boatRig', rig.id)

    for (const [url, prop] of [
      [`/boats/${boat.id}/sails/${sail.id}/edit`, 'sail'],
      [`/boats/${boat.id}/rig/edit`, 'rig'],
    ] as const) {
      const response = await client.get(url).loginAs(user).withInertia()
      const props = response.inertiaProps as Record<string, unknown>
      assert.lengthOf((props[prop] as { tags: TagSummary[] }).tags, 1, prop)
      assert.lengthOf(props.tagOptions as TagSummary[], 1, prop)
    }
  })
})
