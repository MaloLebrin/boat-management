import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import { BoatBatteryFactory } from '#database/factories/boat_battery_factory'
import { BoatGenericEquipmentFactory } from '#database/factories/boat_generic_equipment_factory'
import { BoatInstrumentSourceFactory } from '#database/factories/boat_instrument_source_factory'
import { BoatRigFactory } from '#database/factories/boat_rig_factory'
import { BoatSafetyEquipmentFactory } from '#database/factories/boat_safety_equipment_factory'
import { BoatSailFactory } from '#database/factories/boat_sail_factory'
import { BoatTankFactory } from '#database/factories/boat_tank_factory'
import BoatInstrumentDevice from '#models/boat_instrument_device'
import InventoryItem from '#models/inventory_item'
import Tag from '#models/tag'
import Tagging from '#models/tagging'
import type User from '#models/user'
import AssistantTaggedObjectsService from '#services/assistant_tagged_objects_service'
import AssistantToolsService from '#services/assistant_tools_service'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { normalizeTagName } from '#shared/helpers/tag'
import {
  ASSISTANT_TAG_CATALOGUE_MAX_CHARS,
  ASSISTANT_TAG_CATALOGUE_MAX_TAGS,
} from '#shared/types/assistant'
import {
  ASSISTANT_TOOL_RESULT_MAX_CHARS,
  type AssistantTaggedObjects,
  type AssistantTaggedObjectsError,
} from '#shared/types/assistant_tools'
import {
  createAdminUser,
  createBoatOwnerUser,
  createMechanicUser,
  createMemberUser,
  createStarterAdminUser,
} from '#tests/functional/helpers'
import { restoreFakeAiProvider, swapFakeAiProvider } from '#tests/support/fakes'

/**
 * Tags dans l'assistant IA (#1330) : outil `list_tagged_objects`, tags dans les
 * autres outils, catalogue dans le prompt, cloisonnement et flag `tags` coupé.
 */

async function tag(user: User, name: string) {
  return Tag.create({
    organizationId: user.organizationId!,
    name,
    normalizedName: normalizeTagName(name),
    color: 'sky',
  })
}

/** Un bateau, son moteur, une pièce et un article, tous porteurs du tag. */
async function seedTagged(user: User, tagId: number, boatName = 'Alizé') {
  const organizationId = user.organizationId!
  const boat = await BoatFactory.merge({ organizationId, name: boatName }).create()
  const engine = await BoatEngineFactory.merge({
    boatId: boat.id,
    brand: 'Volvo',
    model: 'D2',
  }).create()
  const part = await BoatEnginePartFactory.merge({
    boatEngineId: engine.id,
    designation: `Filtre ${boatName}`,
  }).create()
  const item = await InventoryItem.create({
    organizationId,
    name: `Bâche ${boatName}`,
    unit: 'unit',
    quantity: 2,
  })
  await Tagging.create({ tagId, boatEngineId: engine.id })
  await Tagging.create({ tagId, boatEnginePartId: part.id })
  await Tagging.create({ tagId, inventoryItemId: item.id })
  return { boat, engine, part, item }
}

/** Totaux à zéro des équipements (#1329) ; les appareils dépendent en plus du plan. */
const NO_EQUIPMENT = {
  boatGenericEquipment: 0,
  boatSail: 0,
  boatBattery: 0,
  boatSafetyEquipment: 0,
  boatTank: 0,
  boatRig: 0,
}

async function setTagsFlag(user: User, enabled: boolean) {
  await new FeatureFlagService(new PlatformAdminActionService()).setGlobal('tags', enabled, {
    userId: user.id,
    ipAddress: null,
  })
}

async function runRaw(user: User, name: string, args: Record<string, unknown>): Promise<string> {
  const service = await app.container.make(AssistantToolsService)
  return service.run(user, { id: 'c1', name, arguments: args })
}

async function search(user: User, args: Record<string, unknown>) {
  return JSON.parse(
    await runRaw(user, 'list_tagged_objects', args)
  ) as unknown as AssistantTaggedObjects & AssistantTaggedObjectsError
}

async function searchError(user: User, args: Record<string, unknown>) {
  const { error } = await search(user, args)
  return error
}

async function toolNames(user: User): Promise<string[]> {
  const service = await app.container.make(AssistantToolsService)
  const definitions = await service.definitionsFor(user)
  return definitions.map((definition) => definition.name)
}

test.group('Assistant — objets par tag (#1330)', (group) => {
  group.each.setup(() => truncateDb())

  test('moteur, pièce et article sortent en une seule réponse, avec bateau et tags', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const urgent = await tag(user, 'Urgent')
    const { boat, engine, part, item } = await seedTagged(user, winter.id)
    await Tagging.create({ tagId: urgent.id, boatEngineId: engine.id })
    // Un moteur sans le tag ne sort pas.
    await BoatEngineFactory.merge({ boatId: boat.id }).create()

    const result = await search(user, { tag: 'hivernage' })

    assert.equal(result.tag, 'Hivernage')
    assert.equal(result.total, 3)
    assert.isFalse(result.truncated)
    assert.deepEqual(result.totalsByType, {
      ...NO_EQUIPMENT,
      boatInstrumentDevice: 0,
      boatEngine: 1,
      boatEnginePart: 1,
      inventoryItem: 1,
    })
    const byType = new Map(result.objects.map((object) => [object.type, object]))
    assert.equal(byType.get('boatEngine')!.id, engine.id)
    assert.include(byType.get('boatEngine')!.label, 'Volvo D2')
    assert.equal(byType.get('boatEngine')!.boatName, 'Alizé')
    assert.deepEqual(byType.get('boatEngine')!.tags, ['Hivernage', 'Urgent'])
    assert.equal(byType.get('boatEnginePart')!.id, part.id)
    assert.include(byType.get('boatEnginePart')!.label, 'Filtre Alizé')
    assert.equal(byType.get('boatEnginePart')!.boatId, boat.id)
    assert.equal(byType.get('inventoryItem')!.id, item.id)
    assert.isNull(byType.get('inventoryItem')!.boatId)
  })

  test('les équipements du bateau sortent aussi, ceux d’une autre organisation non (#1329)', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const stranger = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const now = DateTime.now()
    const seedEquipment = async (organizationId: number, name: string) => {
      const { id: boatId } = await BoatFactory.merge({ organizationId, name }).create()
      const source = await BoatInstrumentSourceFactory.merge({ boatId, organizationId }).create()
      const device = await BoatInstrumentDevice.create({
        sourceId: source.id,
        deviceId: 'evc',
        label: 'evc.0',
        manufacturer: 'Volvo Penta',
        model: 'EVC',
        bus: 'n2k',
        paths: [],
        firstSeenAt: now,
        lastSeenAt: now,
      })
      const generic = await BoatGenericEquipmentFactory.merge({ boatId, name: 'Traceur' }).create()
      const sail = await BoatSailFactory.merge({ boatId, sailType: 'genoa' }).create()
      const battery = await BoatBatteryFactory.merge({ boatId, name: 'Servitude' }).create()
      const safety = await BoatSafetyEquipmentFactory.merge({
        boatId,
        equipmentType: 'life_jacket',
      }).create()
      const tank = await BoatTankFactory.merge({ boatId, name: 'Gazole' }).create()
      const rig = await BoatRigFactory.merge({ boatId, rigType: 'sloop' }).create()
      const links = [
        { boatInstrumentDeviceId: device.id },
        { boatGenericEquipmentId: generic.id },
        { boatSailId: sail.id },
        { boatBatteryId: battery.id },
        { boatSafetyEquipmentId: safety.id },
        { boatTankId: tank.id },
        { boatRigId: rig.id },
      ]
      for (const link of links) await Tagging.create({ tagId: winter.id, ...link })
    }
    await seedEquipment(user.organizationId!, 'Alizé')
    // Lien incohérent posé à la main : le cloisonnement par bateau doit suffire.
    await seedEquipment(stranger.organizationId!, 'Étranger')

    const result = await search(user, { tag: 'hivernage' })

    assert.equal(result.total, 7)
    assert.isTrue(result.objects.every((object) => object.boatName === 'Alizé'))
    assert.deepEqual(Object.fromEntries(result.objects.map(({ type, label }) => [type, label])), {
      boatInstrumentDevice: 'Volvo Penta EVC',
      boatGenericEquipment: 'Traceur',
      boatSail: 'genoa',
      boatBattery: 'Servitude',
      boatSafetyEquipment: 'life_jacket',
      boatTank: 'Gazole',
      boatRig: 'sloop',
    })
  })

  test('casse, accents et espaces du tag ne changent pas le résultat', async ({ assert }) => {
    const user = await createAdminUser()
    const summer = await tag(user, 'Été chantier')
    await seedTagged(user, summer.id)

    const expected = await search(user, { tag: 'Été chantier' })
    assert.equal(expected.total, 3)
    for (const variant of ['ÉTÉ CHANTIER', 'ete  chantier', ' Ete Chantier ']) {
      assert.deepEqual(await search(user, { tag: variant }), expected)
    }
  })

  test('les filtres type et bateau se combinent, un filtre illisible est refusé', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const first = await seedTagged(user, winter.id, 'Alizé')
    await seedTagged(user, winter.id, 'Mistral')

    const engines = await search(user, { tag: 'hivernage', type: 'boatEngine' })
    assert.deepEqual(engines.totalsByType, { boatEngine: 2 })

    const onBoat = await search(user, { tag: 'hivernage', boatId: String(first.boat.id) })
    assert.deepEqual(onBoat.totalsByType, {
      ...NO_EQUIPMENT,
      boatInstrumentDevice: 0,
      boatEngine: 1,
      boatEnginePart: 1,
    })
    assert.isTrue(onBoat.objects.every((object) => object.boatId === first.boat.id))

    const both = await search(user, {
      tag: 'hivernage',
      type: 'boatEngine',
      boatId: first.boat.id,
    })
    assert.deepEqual(
      both.objects.map((object) => object.id),
      [first.engine.id]
    )

    assert.isString(await searchError(user, { tag: 'hivernage', type: 'sail' }))
    assert.isString(await searchError(user, { tag: 'hivernage', boatId: 'Alizé' }))
    // Ni chaîne ni nombre : ignoré, le filtre rendrait toute la flotte.
    for (const boatId of [[first.boat.id], { id: first.boat.id }, true]) {
      assert.isString(await searchError(user, { tag: 'hivernage', boatId }))
    }
    assert.isString(await searchError(user, { tag: 'hivernage', type: ['boatEngine'] }))
    // `null` et chaîne vide : pas de filtre.
    const unfiltered = await search(user, { tag: 'hivernage', type: null, boatId: '' })
    assert.equal(unfiltered.total, 6)
    assert.isString(
      await searchError(user, { tag: 'hivernage', type: 'inventoryItem', boatId: first.boat.id })
    )
    assert.isString(await searchError(user, {}))
  })

  test('un tag inconnu rend les noms proches, un catalogue vide le dit', async ({ assert }) => {
    const user = await createAdminUser()
    assert.equal(await searchError(user, { tag: 'x' }), 'The organization has no tags')

    for (const name of ['À commander', 'Garantie', 'Hivernage']) await tag(user, name)
    const result = await search(user, { tag: 'hivernages' })
    assert.isString(result.error)
    assert.equal(result.availableTags![0], 'Hivernage')
    assert.equal(result.totalTags, 3)
    assert.isUndefined(result.objects)
  })

  test('ni tag, ni objet, ni bateau d’une autre organisation', async ({ assert }) => {
    const user = await createAdminUser()
    const stranger = await createAdminUser()
    const mine = await tag(user, 'Hivernage')
    const theirs = await tag(stranger, 'Hivernage')
    const secret = await tag(stranger, 'Secret')
    const own = await seedTagged(user, mine.id, 'Alizé')
    const foreign = await seedTagged(stranger, theirs.id, 'Intrus')
    await Tagging.create({ tagId: secret.id, boatEngineId: foreign.engine.id })
    // Lien incohérent, impossible par l'app : le périmètre des bateaux tient seul.
    await Tagging.create({ tagId: mine.id, boatEngineId: foreign.engine.id })
    await Tagging.create({ tagId: mine.id, boatEnginePartId: foreign.part.id })
    await Tagging.create({ tagId: mine.id, inventoryItemId: foreign.item.id })

    const raw = await runRaw(user, 'list_tagged_objects', { tag: 'hivernage' })
    assert.notInclude(raw, 'Intrus')
    assert.equal((JSON.parse(raw) as AssistantTaggedObjects).total, 3)

    const unknown = await search(user, { tag: 'Secret' })
    assert.deepEqual(unknown.availableTags, ['Hivernage'])

    const byBoat = await search(user, { tag: 'hivernage', boatId: foreign.boat.id })
    assert.equal(byBoat.error, 'Boat not found in your fleet')
    const ownBoat = await search(user, { tag: 'hivernage', boatId: own.boat.id })
    assert.equal(ownBoat.total, 2)
  })

  test('un bateau à la corbeille emporte ses objets', async ({ assert }) => {
    const user = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const { boat } = await seedTagged(user, winter.id)
    await boat.merge({ deletedAt: boat.createdAt }).save()

    const result = await search(user, { tag: 'hivernage' })
    assert.deepEqual(result.totalsByType, {
      ...NO_EQUIPMENT,
      boatInstrumentDevice: 0,
      boatEngine: 0,
      boatEnginePart: 0,
      inventoryItem: 1,
    })
  })

  test('sans le plan de l’inventaire, aucun article ne sort', async ({ assert }) => {
    const user = await createStarterAdminUser()
    const winter = await tag(user, 'Hivernage')
    await seedTagged(user, winter.id)

    const raw = await runRaw(user, 'list_tagged_objects', { tag: 'hivernage' })
    assert.notInclude(raw, 'Bâche')
    assert.notInclude(raw, 'inventoryItem')
    assert.equal((JSON.parse(raw) as AssistantTaggedObjects).total, 2)
    assert.isString(await searchError(user, { tag: 'hivernage', type: 'inventoryItem' }))
  })

  test('sans inventory.view, aucun article ne sort', async ({ assert }) => {
    const admin = await createAdminUser()
    const winter = await tag(admin, 'Hivernage')
    await seedTagged(admin, winter.id)
    const mechanic = await createMechanicUser(admin.organizationId!)

    // Aucun rôle n'a `boats.view` sans `inventory.view` : l'outil refuse le
    // mécanicien, et le service, appelé seul, lui cache quand même les articles.
    assert.equal(await searchError(mechanic, { tag: 'hivernage' }), 'Not allowed for your role')
    const service = await app.container.make(AssistantTaggedObjectsService)
    const result = await service.search(mechanic, { tag: 'hivernage', type: null, boatId: null })
    assert.equal((result as AssistantTaggedObjects).total, 2)
    assert.notInclude(JSON.stringify(result), 'Bâche')
    assert.notInclude(JSON.stringify(result), 'inventoryItem')
  })

  test('un propriétaire de bateau : outil refusé, service borné à ses bateaux', async ({
    assert,
  }) => {
    const admin = await createAdminUser()
    const winter = await tag(admin, 'Hivernage')
    const owned = await seedTagged(admin, winter.id, 'Alizé')
    const other = await seedTagged(admin, winter.id, 'Mistral')
    const owner = await createBoatOwnerUser(admin.organizationId!)
    await owned.boat.related('owners').attach([owner.id])

    assert.notInclude(await toolNames(owner), 'list_tagged_objects')
    assert.equal(await searchError(owner, { tag: 'hivernage' }), 'Not allowed for your role')

    const service = await app.container.make(AssistantTaggedObjectsService)
    const query = { tag: 'hivernage', type: null, boatId: null }
    const result = (await service.search(owner, query)) as AssistantTaggedObjects
    assert.deepEqual(result.totalsByType, { ...NO_EQUIPMENT, boatEngine: 1, boatEnginePart: 1 })
    assert.isTrue(result.objects.every((object) => object.boatId === owned.boat.id))
    assert.deepEqual(await service.search(owner, { ...query, boatId: other.boat.id }), {
      error: 'Boat not found in your fleet',
    })
  })

  test('une grosse flotte tient dans la borne, en JSON entier et tous types présents', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const { engine } = await seedTagged(user, winter.id, 'É"'.repeat(60))
    const items = await InventoryItem.createMany(
      Array.from({ length: 120 }, (_, i) => ({
        organizationId: user.organizationId!,
        name: `Article ${i} ${'x'.repeat(150)}`,
        unit: 'unit' as const,
        quantity: 1,
      }))
    )
    await Tagging.createMany(items.map((item) => ({ tagId: winter.id, inventoryItemId: item.id })))
    for (let i = 0; i < 19; i++) {
      const extra = await tag(user, `${i} ${'y'.repeat(36)}`)
      await Tagging.create({ tagId: extra.id, boatEngineId: engine.id })
    }

    const raw = await runRaw(user, 'list_tagged_objects', { tag: 'hivernage' })
    assert.isAtMost(raw.length, ASSISTANT_TOOL_RESULT_MAX_CHARS)
    const result = JSON.parse(raw) as AssistantTaggedObjects
    assert.equal(result.total, 123)
    assert.equal(result.totalsByType.inventoryItem, 121)
    assert.isTrue(result.truncated)
    assert.sameMembers(
      [...new Set(result.objects.map((object) => object.type))],
      ['boatEngine', 'boatEnginePart', 'inventoryItem']
    )
  })
})

test.group('Assistant — tags dans les autres outils et flag (#1330)', (group) => {
  group.each.setup(() => truncateDb())

  test('get_boat, get_engine et inventory_status portent les tags', async ({ assert }) => {
    const user = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const { boat, engine } = await seedTagged(user, winter.id)

    const boatResult = JSON.parse(await runRaw(user, 'get_boat', { boatId: boat.id }))
    assert.deepEqual(boatResult.engines[0].tags, ['Hivernage'])
    const engineResult = JSON.parse(await runRaw(user, 'get_engine', { engineId: engine.id }))
    assert.deepEqual(engineResult.tags, ['Hivernage'])
    assert.deepEqual(engineResult.parts[0].tags, ['Hivernage'])
    const inventory = JSON.parse(await runRaw(user, 'inventory_status', {}))
    assert.deepEqual(inventory.items[0].tags, ['Hivernage'])
  })

  test('des tags qui feraient couper le résultat sont retirés, pas la fin du résultat', async ({
    assert,
  }) => {
    const user = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const { engine } = await seedTagged(user, winter.id)
    const long = await Promise.all(
      Array.from({ length: 12 }, (_, i) => tag(user, `${i} ${'y'.repeat(36)}`))
    )
    for (let i = 0; i < 10; i++) {
      const part = await BoatEnginePartFactory.merge({
        boatEngineId: engine.id,
        designation: `Pièce ${i}`,
      }).create()
      const item = await InventoryItem.create({
        organizationId: user.organizationId!,
        name: `Article ${i}`,
        unit: 'unit',
        quantity: 1,
      })
      await Tagging.createMany(long.map(({ id }) => ({ tagId: id, boatEnginePartId: part.id })))
      await Tagging.createMany(long.map(({ id }) => ({ tagId: id, inventoryItemId: item.id })))
    }

    const engineResult = JSON.parse(await runRaw(user, 'get_engine', { engineId: engine.id }))
    assert.isTrue(engineResult.tagsOmitted)
    assert.lengthOf(engineResult.parts, 11)
    assert.isArray(engineResult.lowStockParts)
    const inventory = JSON.parse(await runRaw(user, 'inventory_status', {}))
    assert.isTrue(inventory.tagsOmitted)
    assert.lengthOf(inventory.items, 11)
    assert.isArray(inventory.openOrders)
    assert.notInclude(JSON.stringify([engineResult, inventory]), '"tags"')
  })

  test('flag coupé : outil inexistant et aucun tag dans les autres outils', async ({ assert }) => {
    const user = await createAdminUser()
    const winter = await tag(user, 'Hivernage')
    const { boat, engine } = await seedTagged(user, winter.id)
    assert.include(await toolNames(user), 'list_tagged_objects')
    await setTagsFlag(user, false)

    assert.notInclude(await toolNames(user), 'list_tagged_objects')
    const refused = JSON.parse(await runRaw(user, 'list_tagged_objects', { tag: 'hivernage' }))
    assert.equal(refused.error, 'Unknown tool "list_tagged_objects"')
    assert.notInclude(refused.validTools, 'list_tagged_objects')

    for (const [name, args] of [
      ['get_boat', { boatId: boat.id }],
      ['get_engine', { engineId: engine.id }],
      ['inventory_status', {}],
    ] as const) {
      const raw = await runRaw(user, name, args)
      assert.isUndefined(JSON.parse(raw).error)
      assert.notInclude(raw, 'Hivernage')
      assert.notInclude(raw, '"tags"')
    }
  })
})

test.group('Assistant — catalogue de tags dans le prompt (#1330)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreFakeAiProvider())

  const answer = JSON.stringify({ type: 'answer', message: 'OK' })

  test('le modèle reçoit le catalogue, appelle l’outil et répond', async ({ assert, client }) => {
    const user = await createAdminUser()
    const member = await createMemberUser(user.organizationId!)
    const winter = await tag(user, 'Hivernage')
    await seedTagged(user, winter.id)
    const calls = swapFakeAiProvider([
      { toolCalls: [{ id: 'c1', name: 'list_tagged_objects', arguments: { tag: 'HIVERNAGE' } }] },
      answer,
    ])

    await client
      .post('/assistant/conversations')
      .loginAs(member)
      .json({ message: 'Qu’est-ce qui est tagué hivernage ?' })
      .redirects(0)

    assert.lengthOf(calls, 2)
    assert.include(calls[0].messages[0].content, '"Hivernage"')
    const toolMessage = calls[1].messages.find((message) => message.role === 'tool')!
    assert.equal((JSON.parse(toolMessage.content) as AssistantTaggedObjects).total, 3)
  })

  test('le catalogue est borné, avec mention de la troncature', async ({ assert, client }) => {
    const user = await createAdminUser()
    for (let i = 0; i < ASSISTANT_TAG_CATALOGUE_MAX_TAGS + 5; i++) {
      await tag(user, `t${String(i).padStart(2, '0')}`)
    }
    const calls = swapFakeAiProvider(answer)
    const send = async () => {
      await client
        .post('/assistant/conversations')
        .loginAs(user)
        .json({ message: 'Bonjour' })
        .redirects(0)
      return calls
        .at(-1)!
        .messages[0].content.split('\n')
        .find((line) => line.includes('list_tagged_objects'))!
    }

    const byCount = await send()
    assert.include(byCount, '"t59"')
    assert.notInclude(byCount, '"t60"')
    assert.match(byCount, /5 (more|autres) tags/)

    // Des noms longs : c'est la longueur qui coupe, avant le nombre.
    await Tag.query().where('organizationId', user.organizationId!).delete()
    for (let i = 0; i < 50; i++) await tag(user, `${String(i).padStart(2, '0')}${'z'.repeat(38)}`)
    const byLength = await send()
    assert.isBelow(byLength.length, ASSISTANT_TAG_CATALOGUE_MAX_CHARS + 250)
    assert.match(byLength, /\d+ (more|autres) tags/)
  })

  test('pas de section sans tag, flag coupé, ou pour un rôle sans l’outil', async ({
    assert,
    client,
  }) => {
    const user = await createAdminUser()
    const mechanic = await createMechanicUser(user.organizationId!)
    const calls = swapFakeAiProvider(answer)
    const promptFor = async (author: User) => {
      await client
        .post('/assistant/conversations')
        .loginAs(author)
        .json({ message: 'Bonjour' })
        .redirects(0)
      return calls.at(-1)!.messages[0].content
    }

    assert.notInclude(await promptFor(user), 'list_tagged_objects')
    await tag(user, 'Hivernage')
    assert.include(await promptFor(user), 'Hivernage')
    assert.notInclude(await promptFor(mechanic), 'Hivernage')
    await setTagsFlag(user, false)
    assert.notInclude(await promptFor(user), 'Hivernage')
    assert.lengthOf(calls, 4)
  })
})
