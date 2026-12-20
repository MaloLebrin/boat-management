import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { truncateDb } from '#tests/utils/db'
import InventoryItem from '#models/inventory_item'
import Tag from '#models/tag'
import Tagging from '#models/tagging'
import type User from '#models/user'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { TAGS_PER_OBJECT_LIMIT, TAGS_PER_ORGANIZATION_LIMIT } from '#shared/constants/tags'
import { normalizeTagName } from '#shared/helpers/tag'
import type { InventoryFilters, InventoryItemRow } from '#shared/types/inventory'
import type { TagSummary } from '#shared/types/tag'
import { createAdminUser, createMemberUser } from '#tests/functional/helpers'

/**
 * Tags des articles d'inventaire (#1163) : saisie à la création et à la
 * modification, pastilles, filtre par tag, recherche sur le nom du tag, et
 * flag `tags` (coupé : rien n'est lu ni écrit).
 */

async function item(user: User, name: string) {
  return InventoryItem.create({
    organizationId: user.organizationId!,
    name,
    unit: 'unit',
    quantity: 2,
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

async function link(tagId: number, inventoryItemId: number) {
  return Tagging.create({ tagId, inventoryItemId })
}

async function tagNamesOf(inventoryItemId: number): Promise<string[]> {
  const rows = await Tagging.query()
    .where('inventoryItemId', inventoryItemId)
    .preload('tag')
    .orderBy('id', 'asc')
  return rows.map((row) => row.tag.name).sort()
}

async function setTagsFlag(user: User, enabled: boolean) {
  await new FeatureFlagService(new PlatformAdminActionService()).setGlobal('tags', enabled, {
    userId: user.id,
    ipAddress: null,
  })
}

interface IndexProps {
  items: InventoryItemRow[]
  filters: InventoryFilters
  tagOptions: TagSummary[]
}

test.group('Inventaire — tags, saisie (#1163)', (group) => {
  group.each.setup(() => truncateDb())

  test('un member tague un article à la création : nom connu repris, nom inconnu créé', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const member = await createMemberUser(admin.organizationId!)
    const winter = await tag(admin, 'Hivernage', 'mint')

    const response = await client
      .post('/inventory')
      .loginAs(member)
      .json({ name: 'Turbine', unit: 'unit', tags: ['hivernage', 'À commander', 'HIVERNAGE'] })
      .redirects(0)

    response.assertFlashMessage('success', 'Item added to the inventory.')
    const created = await InventoryItem.query().firstOrFail()
    assert.deepEqual(await tagNamesOf(created.id), ['Hivernage', 'À commander'].sort())
    const tags = await Tag.query().where('organizationId', admin.organizationId!)
    assert.lengthOf(tags, 2)
    assert.isTrue(tags.some((t) => t.id === winter.id))
  })

  test('modifier remplace les tags ; sans champ ils restent, une liste vide les retire', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    const urgent = await tag(admin, 'Urgent')
    await link(urgent.id, turbine.id)

    await client
      .put(`/inventory/${turbine.id}`)
      .loginAs(admin)
      .json({ name: 'Turbine', unit: 'unit', tags: ['Garantie', 'Urgent'] })
      .redirects(0)
    assert.deepEqual(await tagNamesOf(turbine.id), ['Garantie', 'Urgent'])

    await client
      .put(`/inventory/${turbine.id}`)
      .loginAs(admin)
      .json({ name: 'Turbine Volvo', unit: 'unit' })
      .redirects(0)
    assert.deepEqual(await tagNamesOf(turbine.id), ['Garantie', 'Urgent'])

    await client
      .put(`/inventory/${turbine.id}`)
      .loginAs(admin)
      .json({ name: 'Turbine Volvo', unit: 'unit', tags: [] })
      .redirects(0)
    assert.deepEqual(await tagNamesOf(turbine.id), [])
    // Le catalogue garde ses tags : retirer un lien ne supprime pas le tag.
    assert.lengthOf(await Tag.all(), 2)
  })

  test(`refuse plus de ${TAGS_PER_OBJECT_LIMIT} tags sur un article`, async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const names = Array.from({ length: TAGS_PER_OBJECT_LIMIT + 1 }, (_, i) => `tag ${i}`)

    const response = await client
      .post('/inventory')
      .loginAs(admin)
      .json({ name: 'Turbine', unit: 'unit', tags: names })
      .redirects(0)

    response.assertStatus(302)
    assert.lengthOf(await InventoryItem.all(), 0)
    assert.lengthOf(await Tag.all(), 0)
  })

  test('catalogue plein : un nom inconnu refuse tout l’enregistrement, article compris', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    await setTagsFlag(admin, true)
    await Tag.createMany(
      Array.from({ length: TAGS_PER_ORGANIZATION_LIMIT }, (_, index) => ({
        organizationId: admin.organizationId!,
        name: `Tag ${index}`,
        normalizedName: `tag ${index}`,
        color: 'sky' as const,
      }))
    )
    const anode = await item(admin, 'Anode')

    const created = await client
      .post('/inventory')
      .loginAs(admin)
      .header('referer', '/inventory')
      .json({ name: 'Turbine', unit: 'unit', tags: ['Tag 1', 'Inédit'] })
      .redirects(0)
    created.assertStatus(302)
    created.assertHeader('location', '/inventory')
    created.assertFlashMessage(
      'error',
      `Limit of ${TAGS_PER_ORGANIZATION_LIMIT} tags reached: delete a tag before creating another one.`
    )
    assert.isNull(await InventoryItem.findBy('name', 'Turbine'))

    const updated = await client
      .put(`/inventory/${anode.id}`)
      .loginAs(admin)
      .header('referer', '/inventory')
      .json({ name: 'Anode zinc', unit: 'unit', tags: ['Inédit'] })
      .redirects(0)
    updated.assertStatus(302)
    updated.assertHeader('location', '/inventory')
    await anode.refresh()
    assert.equal(anode.name, 'Anode')
    assert.deepEqual(await tagNamesOf(anode.id), [])
    const count = await db.from('tags').count('* as total').first()
    assert.equal(Number(count?.total), TAGS_PER_ORGANIZATION_LIMIT)
  })

  test('flag coupé : les tags envoyés sont ignorés', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await setTagsFlag(admin, false)
    const turbine = await item(admin, 'Turbine')
    const urgent = await tag(admin, 'Urgent')
    await link(urgent.id, turbine.id)

    await client
      .post('/inventory')
      .loginAs(admin)
      .json({ name: 'Anode', unit: 'unit', tags: ['Hivernage'] })
      .redirects(0)
    await client
      .put(`/inventory/${turbine.id}`)
      .loginAs(admin)
      .json({ name: 'Turbine', unit: 'unit', tags: [] })
      .redirects(0)

    assert.lengthOf(await InventoryItem.all(), 2)
    assert.lengthOf(await Tag.all(), 1)
    assert.deepEqual(await tagNamesOf(turbine.id), ['Urgent'])
  })
})

test.group('Inventaire — tags, liste et fiche (#1163)', (group) => {
  group.each.setup(() => truncateDb())

  test('la liste porte les tags de chaque article et le catalogue', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const other = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    await item(admin, 'Anode')
    const urgent = await tag(admin, 'Urgent', 'coral')
    const winter = await tag(admin, 'Hivernage', 'mint')
    await tag(other, 'Autre org')
    await link(urgent.id, turbine.id)
    await link(winter.id, turbine.id)

    const response = await client.get('/inventory').loginAs(admin).withInertia()

    response.assertStatus(200)
    const props = response.inertiaProps as unknown as IndexProps
    const rows = new Map(props.items.map((row) => [row.name, row]))
    assert.deepEqual(rows.get('Turbine')!.tags, [
      { id: winter.id, name: 'Hivernage', color: 'mint' },
      { id: urgent.id, name: 'Urgent', color: 'coral' },
    ])
    assert.deepEqual(rows.get('Anode')!.tags, [])
    assert.deepEqual(
      props.tagOptions.map((option) => option.name),
      ['Hivernage', 'Urgent']
    )
    assert.isNull(props.filters.tag)
  })

  test('?tag= filtre la liste ; un tag hors catalogue (autre organisation, supprimé) est ignoré', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const other = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    await item(admin, 'Anode')
    const urgent = await tag(admin, 'Urgent')
    await link(urgent.id, turbine.id)
    const foreignItem = await item(other, 'Chez B')
    const foreign = await tag(other, 'Urgent')
    await link(foreign.id, foreignItem.id)

    const filtered = await client.get(`/inventory?tag=${urgent.id}`).loginAs(admin).withInertia()
    const props = filtered.inertiaProps as unknown as IndexProps
    assert.deepEqual(
      props.items.map((row) => row.name),
      ['Turbine']
    )
    assert.equal(props.filters.tag, urgent.id)

    // Le tag d'une autre organisation ne filtre pas et ne montre rien de chez elle.
    const leak = await client.get(`/inventory?tag=${foreign.id}`).loginAs(admin).withInertia()
    const leakProps = leak.inertiaProps as unknown as IndexProps
    assert.deepEqual(leakProps.items.map((row) => row.name).sort(), ['Anode', 'Turbine'])
    assert.isNull(leakProps.filters.tag)

    // Un tag supprimé depuis (ancien lien) : la liste reste complète, le filtre retombe.
    await urgent.delete()
    const stale = await client.get(`/inventory?tag=${urgent.id}`).loginAs(admin).withInertia()
    const staleProps = stale.inertiaProps as unknown as IndexProps
    assert.lengthOf(staleProps.items, 2)
    assert.isNull(staleProps.filters.tag)
  })

  test('la recherche trouve un article par le nom de son tag, casse et accents ignorés', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    await item(admin, 'Anode')
    const summer = await tag(admin, 'Été 2027')
    await link(summer.id, turbine.id)

    const response = await client.get('/inventory?q=ETE').loginAs(admin).withInertia()

    const props = response.inertiaProps as unknown as IndexProps
    assert.deepEqual(
      props.items.map((row) => row.name),
      ['Turbine']
    )
  })

  test('la fiche porte les tags de l’article et le catalogue', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    const urgent = await tag(admin, 'Urgent', 'coral')
    await tag(admin, 'Hivernage')
    await link(urgent.id, turbine.id)

    const response = await client.get(`/inventory/${turbine.id}`).loginAs(admin).withInertia()

    response.assertStatus(200)
    const props = response.inertiaProps as unknown as {
      item: InventoryItemRow
      tagOptions: TagSummary[]
    }
    assert.deepEqual(props.item.tags, [{ id: urgent.id, name: 'Urgent', color: 'coral' }])
    assert.lengthOf(props.tagOptions, 2)
  })

  test('flag coupé : ni pastilles, ni catalogue, ni filtre, ni recherche par tag', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    await setTagsFlag(admin, false)
    const turbine = await item(admin, 'Turbine')
    await item(admin, 'Anode')
    const urgent = await tag(admin, 'Urgent')
    await link(urgent.id, turbine.id)

    const list = await client.get(`/inventory?tag=${urgent.id}`).loginAs(admin).withInertia()
    const props = list.inertiaProps as unknown as IndexProps
    assert.lengthOf(props.items, 2)
    assert.isTrue(props.items.every((row) => row.tags.length === 0))
    assert.lengthOf(props.tagOptions, 0)
    assert.isNull(props.filters.tag)

    const search = await client.get('/inventory?q=urgent').loginAs(admin).withInertia()
    assert.lengthOf((search.inertiaProps as unknown as IndexProps).items, 0)

    const show = await client.get(`/inventory/${turbine.id}`).loginAs(admin).withInertia()
    const showProps = show.inertiaProps as unknown as { item: InventoryItemRow }
    assert.deepEqual(showProps.item.tags, [])
  })
})

test.group('Inventaire — tags, cycle de vie (#1163)', (group) => {
  group.each.setup(() => truncateDb())

  test('supprimer un article supprime ses liens, pas le tag', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    const urgent = await tag(admin, 'Urgent')
    await link(urgent.id, turbine.id)

    await client.delete(`/inventory/${turbine.id}`).loginAs(admin).redirects(0)

    assert.lengthOf(await Tagging.all(), 0)
    assert.isNotNull(await Tag.find(urgent.id))
  })

  test('supprimer un tag le retire de l’article ; le compteur d’usage compte les articles', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    const anode = await item(admin, 'Anode')
    const urgent = await tag(admin, 'Urgent')
    await link(urgent.id, turbine.id)
    await link(urgent.id, anode.id)

    const catalog = await client.get('/settings/tags').loginAs(admin).withInertia()
    const rows = catalog.inertiaProps.tags as { name: string; usageCount: number }[]
    assert.deepEqual(rows, [{ ...rows[0], name: 'Urgent', usageCount: 2 }])

    await client.delete(`/settings/tags/${urgent.id}`).loginAs(admin).redirects(0)
    assert.deepEqual(await tagNamesOf(turbine.id), [])
  })

  test('un lien vise exactement un objet : la base refuse un lien sans cible', async ({
    assert,
  }) => {
    const admin = await createAdminUser()
    const urgent = await tag(admin, 'Urgent')

    await assert.rejects(
      () => db.table('taggings').insert({ tag_id: urgent.id, created_at: new Date() }),
      /taggings_one_target/
    )
  })

  test('un même tag ne se pose qu’une fois sur un article', async ({ assert }) => {
    const admin = await createAdminUser()
    const turbine = await item(admin, 'Turbine')
    const urgent = await tag(admin, 'Urgent')
    await link(urgent.id, turbine.id)

    await assert.rejects(() => link(urgent.id, turbine.id))
  })
})
