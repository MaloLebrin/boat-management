import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { truncateDb } from '#tests/utils/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatEnginePartFactory } from '#database/factories/boat_engine_part_factory'
import BoatEngine from '#models/boat_engine'
import BoatEnginePart from '#models/boat_engine_part'
import Tag from '#models/tag'
import Tagging from '#models/tagging'
import type User from '#models/user'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { TAGS_PER_OBJECT_LIMIT, TAGS_PER_ORGANIZATION_LIMIT } from '#shared/constants/tags'
import { normalizeTagName } from '#shared/helpers/tag'
import type { BoatShowEngine, BoatShowEnginePart } from '#shared/types/boat_show'
import type { EngineListFilters, EngineListItem } from '#shared/types/engine'
import type { TagSummary } from '#shared/types/tag'
import { createAdminUser, createMechanicUser, createMemberUser } from '#tests/functional/helpers'

/**
 * Tags des moteurs et des pièces moteur (#1255) : saisie, pastilles, filtre et
 * recherche de l'inventaire moteur, cycle de vie, et flag `tags` coupé.
 */

async function seed(brand = 'Volvo Penta') {
  const user = await createAdminUser()
  const boat = await BoatFactory.merge({
    organizationId: user.organizationId!,
    name: 'Alizé',
  }).create()
  const engine = await BoatEngineFactory.merge({ boatId: boat.id, brand, model: 'D2' }).create()
  return { user, boat, engine, engineUrl: `/boats/${boat.id}/engines/${engine.id}` }
}

async function tag(user: User, name: string, color: Tag['color'] = 'sky') {
  return Tag.create({
    organizationId: user.organizationId!,
    name,
    normalizedName: normalizeTagName(name),
    color,
  })
}

async function tagNames(column: 'boatEngineId' | 'boatEnginePartId', id: number) {
  const rows = await Tagging.query().where(column, id).preload('tag')
  return rows.map((row) => row.tag.name).sort()
}

async function setTagsFlag(user: User, enabled: boolean) {
  await new FeatureFlagService(new PlatformAdminActionService()).setGlobal('tags', enabled, {
    userId: user.id,
    ipAddress: null,
  })
}

interface IndexProps {
  engines: { data: EngineListItem[] }
  filters: EngineListFilters
  tagOptions: TagSummary[]
}

test.group('Moteurs — tags, saisie (#1255)', (group) => {
  group.each.setup(() => truncateDb())

  test('un member tague un moteur à la création : nom connu repris, nom inconnu créé', async ({
    client,
    assert,
  }) => {
    const { user, boat, engine } = await seed()
    const member = await createMemberUser(user.organizationId!)
    await tag(user, 'Hivernage')

    await client
      .post(`/boats/${boat.id}/engines`)
      .loginAs(member)
      .json({ kind: 'outboard', tags: ['hivernage', 'À commander'] })
      .redirects(0)

    const created = await BoatEngine.query().whereNot('id', engine.id).firstOrFail()
    assert.deepEqual(
      await tagNames('boatEngineId', created.id),
      ['Hivernage', 'À commander'].sort()
    )
    assert.lengthOf(await Tag.all(), 2)
  })

  test('modifier remplace les tags ; absents ils restent, un champ vide les retire', async ({
    client,
    assert,
  }) => {
    const { user, engine, engineUrl } = await seed()
    const put = (body: Record<string, unknown>) =>
      client
        .put(engineUrl)
        .loginAs(user)
        .json({ kind: 'outboard', ...body })
        .redirects(0)

    await put({ tags: ['Garantie', 'Urgent'] })
    await put({ tags: ['Urgent', 'Atelier'] })
    assert.deepEqual(await tagNames('boatEngineId', engine.id), ['Atelier', 'Urgent'])

    await put({ brand: 'Yanmar' })
    assert.deepEqual(await tagNames('boatEngineId', engine.id), ['Atelier', 'Urgent'])

    // Ce qu'envoie un `<Form>` sans tag : une chaîne vide.
    await put({ tags: '' })
    assert.deepEqual(await tagNames('boatEngineId', engine.id), [])
    assert.lengthOf(await Tag.all(), 3)
  })

  test('même contrat pour une pièce moteur', async ({ client, assert }) => {
    const { user, engineUrl } = await seed()

    await client
      .post(`${engineUrl}/parts`)
      .loginAs(user)
      .json({ designation: 'Turbine', tags: ['Urgent'] })
      .redirects(0)
    const part = await BoatEnginePart.firstOrFail()
    assert.deepEqual(await tagNames('boatEnginePartId', part.id), ['Urgent'])

    const put = (body: Record<string, unknown>) =>
      client
        .put(`${engineUrl}/parts/${part.id}`)
        .loginAs(user)
        .json({ designation: 'Turbine', ...body })
        .redirects(0)
    await put({ tags: ['Garantie'] })
    await put({})
    assert.deepEqual(await tagNames('boatEnginePartId', part.id), ['Garantie'])
    await put({ tags: '' })
    assert.deepEqual(await tagNames('boatEnginePartId', part.id), [])
  })

  test(`plus de ${TAGS_PER_OBJECT_LIMIT} tags ou catalogue plein : rien n’est enregistré`, async ({
    client,
    assert,
  }) => {
    const { user, engine, engineUrl } = await seed()
    const put = (tags: string[]) =>
      client
        .put(engineUrl)
        .loginAs(user)
        .json({ kind: 'outboard', brand: 'Yanmar', tags })
        .redirects(0)

    await put(Array.from({ length: TAGS_PER_OBJECT_LIMIT + 1 }, (_, i) => `t${i}`))
    assert.lengthOf(await Tag.all(), 0)

    await Tag.createMany(
      Array.from({ length: TAGS_PER_ORGANIZATION_LIMIT }, (_, i) => ({
        organizationId: user.organizationId!,
        name: `Tag ${i}`,
        normalizedName: `tag ${i}`,
        color: 'sky' as const,
      }))
    )
    await put(['Inédit'])
    const created = await client
      .post(`${engineUrl}/parts`)
      .loginAs(user)
      .json({ designation: 'Turbine', tags: ['Inédit'] })
      .redirects(0)

    created.assertFlashMessage(
      'error',
      `Limit of ${TAGS_PER_ORGANIZATION_LIMIT} tags reached: delete a tag before creating another one.`
    )
    await engine.refresh()
    assert.equal(engine.brand, 'Volvo Penta')
    assert.lengthOf(await BoatEnginePart.all(), 0)
  })

  test('un mécanicien ne tague pas un moteur', async ({ client, assert }) => {
    const { user, engine, engineUrl } = await seed()
    const mechanic = await createMechanicUser(user.organizationId!)

    await client
      .put(engineUrl)
      .loginAs(mechanic)
      .json({ kind: 'outboard', tags: ['Urgent'] })
      .redirects(0)

    assert.deepEqual(await tagNames('boatEngineId', engine.id), [])
    assert.lengthOf(await Tag.all(), 0)
  })
})

test.group('Moteurs — tags, listes et fiches (#1255)', (group) => {
  group.each.setup(() => truncateDb())

  test('/engines porte les tags, filtre par tag et ignore un tag hors catalogue', async ({
    client,
    assert,
  }) => {
    const { user, boat, engine } = await seed()
    await BoatEngineFactory.merge({ boatId: boat.id, brand: 'Yanmar', model: '3YM' }).create()
    const urgent = await tag(user, 'Urgent', 'coral')
    await Tagging.create({ tagId: urgent.id, boatEngineId: engine.id })
    const foreign = await tag(await createAdminUser(), 'Urgent')
    const visit = async (query: string) => {
      const response = await client.get(`/engines${query}`).loginAs(user).withInertia()
      return response.inertiaProps as unknown as IndexProps
    }

    const all = await visit('')
    const byBrand = new Map(all.engines.data.map((row) => [row.brand, row]))
    assert.deepEqual(byBrand.get('Volvo Penta')!.tags, [
      { id: urgent.id, name: 'Urgent', color: 'coral' },
    ])
    assert.deepEqual(byBrand.get('Yanmar')!.tags, [])
    assert.deepEqual(
      all.tagOptions.map((option) => option.id),
      [urgent.id]
    )

    const filtered = await visit(`?tag=${urgent.id}`)
    assert.deepEqual(
      filtered.engines.data.map((row) => row.id),
      [engine.id]
    )
    assert.equal(filtered.filters.tag, urgent.id)

    const leak = await visit(`?tag=${foreign.id}`)
    assert.lengthOf(leak.engines.data, 2)
    assert.equal(leak.filters.tag, 0)
  })

  test('la recherche trouve un moteur par son tag, casse et accents ignorés', async ({
    client,
    assert,
  }) => {
    const { user, boat, engine } = await seed()
    await BoatEngineFactory.merge({
      boatId: boat.id,
      brand: 'Yanmar',
      model: '3YM',
      serialNumber: 'X1',
    }).create()
    const summer = await tag(user, 'Été 2027')
    await Tagging.create({ tagId: summer.id, boatEngineId: engine.id })

    const response = await client.get('/engines?q=ETE 2027').loginAs(user).withInertia()

    const props = response.inertiaProps as unknown as IndexProps
    assert.deepEqual(
      props.engines.data.map((row) => row.id),
      [engine.id]
    )
  })

  test('les fiches moteur, édition et pièce portent leurs tags et le catalogue', async ({
    client,
    assert,
  }) => {
    const { user, engine, engineUrl } = await seed()
    const part = await BoatEnginePartFactory.merge({ boatEngineId: engine.id }).create()
    const urgent = await tag(user, 'Urgent')
    const winter = await tag(user, 'Hivernage')
    await Tagging.create({ tagId: urgent.id, boatEngineId: engine.id })
    await Tagging.create({ tagId: winter.id, boatEnginePartId: part.id })
    const names = (tags: TagSummary[]) => tags.map((summary) => summary.name)
    const visit = async (url: string) => {
      const response = await client.get(url).loginAs(user).withInertia()
      response.assertStatus(200)
      return response.inertiaProps as unknown as {
        engine: BoatShowEngine
        part: BoatShowEnginePart
        tagOptions: TagSummary[]
      }
    }

    const show = await visit(engineUrl)
    assert.deepEqual(names(show.engine.tags), ['Urgent'])
    assert.deepEqual(names(show.engine.parts[0]!.tags), ['Hivernage'])
    assert.deepEqual(names(show.tagOptions), ['Hivernage', 'Urgent'])

    const edit = await visit(`${engineUrl}/edit`)
    assert.deepEqual(names(edit.engine.tags), ['Urgent'])
    assert.lengthOf(edit.tagOptions, 2)

    const partShow = await visit(`${engineUrl}/parts/${part.id}`)
    assert.deepEqual(names(partShow.part.tags), ['Hivernage'])
    assert.lengthOf(partShow.tagOptions, 2)
  })

  test('flag coupé : rien n’est lu, et la saisie est ignorée', async ({ client, assert }) => {
    const { user, engine, engineUrl } = await seed()
    await setTagsFlag(user, false)
    const urgent = await tag(user, 'Urgent')
    await Tagging.create({ tagId: urgent.id, boatEngineId: engine.id })

    const list = await client.get(`/engines?tag=${urgent.id}`).loginAs(user).withInertia()
    const props = list.inertiaProps as unknown as IndexProps
    assert.lengthOf(props.engines.data, 1)
    assert.deepEqual(props.engines.data[0]!.tags, [])
    assert.lengthOf(props.tagOptions, 0)
    assert.equal(props.filters.tag, 0)

    const search = await client.get('/engines?q=urgent').loginAs(user).withInertia()
    assert.lengthOf((search.inertiaProps as unknown as IndexProps).engines.data, 0)

    const show = await client.get(engineUrl).loginAs(user).withInertia()
    assert.deepEqual((show.inertiaProps as unknown as { engine: BoatShowEngine }).engine.tags, [])

    await client.put(engineUrl).loginAs(user).json({ kind: 'outboard', tags: '' }).redirects(0)
    assert.deepEqual(await tagNames('boatEngineId', engine.id), ['Urgent'])
  })
})

test.group('Moteurs — tags, cycle de vie (#1255)', (group) => {
  group.each.setup(() => truncateDb())

  test('le compteur d’usage compte moteurs et pièces ; supprimer le moteur supprime ces liens', async ({
    client,
    assert,
  }) => {
    const { user, engine } = await seed()
    const part = await BoatEnginePartFactory.merge({ boatEngineId: engine.id }).create()
    const urgent = await tag(user, 'Urgent')
    await Tagging.create({ tagId: urgent.id, boatEngineId: engine.id })
    await Tagging.create({ tagId: urgent.id, boatEnginePartId: part.id })

    const catalog = await client.get('/settings/tags').loginAs(user).withInertia()
    const rows = catalog.inertiaProps.tags as { usageCount: number }[]
    assert.equal(rows[0]!.usageCount, 2)

    await engine.delete()
    assert.lengthOf(await Tagging.all(), 0)
    assert.isNotNull(await Tag.find(urgent.id))
  })

  test('la base refuse un lien à deux cibles et un tag posé deux fois', async ({ assert }) => {
    const { user, engine } = await seed()
    const part = await BoatEnginePartFactory.merge({ boatEngineId: engine.id }).create()
    const urgent = await tag(user, 'Urgent')
    const link = { tag_id: urgent.id, boat_engine_id: engine.id, created_at: new Date() }

    await assert.rejects(
      () => db.table('taggings').insert({ ...link, boat_engine_part_id: part.id }),
      /taggings_one_target/
    )
    await db.table('taggings').insert(link)
    await assert.rejects(() => db.table('taggings').insert(link), /unique/)
  })
})
