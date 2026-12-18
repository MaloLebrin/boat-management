import { test } from '@japa/runner'
import InventoryItem from '#models/inventory_item'
import Tag from '#models/tag'
import Tagging from '#models/tagging'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import TagService from '#services/tag_service'
import { createAdminUser, createMechanicUser, createMemberUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'
import { TAG_NAME_MAX_LENGTH, TAGS_PER_ORGANIZATION_LIMIT } from '#shared/constants/tags'
import { normalizeTagName } from '#shared/helpers/tag'
import type { TagRow } from '#shared/types/tag'
import type User from '#models/user'

/**
 * Catalogue de tags, Réglages → Tags (#1157) : CRUD scopé par organisation,
 * unicité à la casse et aux accents près, policy, et flag `tags`.
 */

async function setTagsFlag(user: User, enabled: boolean) {
  await new FeatureFlagService(new PlatformAdminActionService()).setGlobal('tags', enabled, {
    userId: user.id,
    ipAddress: null,
  })
}

async function enableTags(user: User) {
  await setTagsFlag(user, true)
}

/** Lien vers un article d'inventaire (#1163) : un lien vise toujours un objet. */
async function tagItem(organizationId: number, tagId: number, name = 'Filtre à huile') {
  const item = await InventoryItem.create({ organizationId, name, unit: 'unit', quantity: 1 })
  return Tagging.create({ tagId, inventoryItemId: item.id })
}

async function createTag(organizationId: number, name: string, color: Tag['color'] = 'sky') {
  return Tag.create({ organizationId, name, normalizedName: normalizeTagName(name), color })
}

test.group('Réglages → Tags (#1157)', (group) => {
  group.each.setup(() => truncateDb())

  test('flag coupé : la page répond 404 et la création est refusée', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await setTagsFlag(admin, false)

    const page = await client.get('/settings/tags').loginAs(admin).redirects(0)
    page.assertStatus(404)

    const write = await client
      .post('/settings/tags')
      .loginAs(admin)
      .form({ name: 'Hivernage', color: 'sky' })
      .redirects(0)
    write.assertStatus(302)
    write.assertFlashMessage('error', 'This feature is temporarily unavailable.')
    assert.lengthOf(await Tag.all(), 0)
  })

  test('un anonyme est renvoyé vers la connexion', async ({ client }) => {
    const response = await client.get('/settings/tags').redirects(0)
    response.assertStatus(302)
    response.assertHeader('location', '/login')
  })

  test('liste le catalogue de l’organisation, trié, avec le nombre d’objets tagués', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    const other = await createAdminUser()
    await enableTags(admin)
    const urgent = await createTag(admin.organizationId!, 'Urgent', 'coral')
    await createTag(admin.organizationId!, 'Hivernage', 'mint')
    await createTag(other.organizationId!, 'Autre org')
    await tagItem(admin.organizationId!, urgent.id, 'Filtre à huile')
    await tagItem(admin.organizationId!, urgent.id, 'Impeller')

    const response = await client.get('/settings/tags').loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('settings/tags')
    const tags = response.inertiaProps.tags as TagRow[]
    assert.deepEqual(
      tags.map((tag) => [tag.name, tag.color, tag.usageCount]),
      [
        ['Hivernage', 'mint', 0],
        ['Urgent', 'coral', 2],
      ]
    )
    assert.equal(response.inertiaProps.limit, TAGS_PER_ORGANIZATION_LIMIT)
  })

  test('un member crée un tag, nom rogné', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const member = await createMemberUser(admin.organizationId!)
    await enableTags(admin)

    const response = await client
      .post('/settings/tags')
      .loginAs(member)
      .form({ name: '  À   commander ', color: 'amber' })
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('success', 'Tag created.')
    const tag = await Tag.findByOrFail('organizationId', admin.organizationId!)
    assert.equal(tag.name, 'À commander')
    assert.equal(tag.normalizedName, 'a commander')
    assert.equal(tag.color, 'amber')
  })

  test('un nom de 40 syllabes hangul se crée sans dépasser la colonne', async ({
    client,
    assert,
  }) => {
    const admin = await createAdminUser()
    await enableTags(admin)
    const name = '한'.repeat(TAG_NAME_MAX_LENGTH)

    const response = await client
      .post('/settings/tags')
      .loginAs(admin)
      .form({ name, color: 'mint' })
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('success', 'Tag created.')
    const tag = await Tag.findByOrFail('organizationId', admin.organizationId!)
    assert.equal(tag.name, name)
    assert.lengthOf(tag.normalizedName, TAG_NAME_MAX_LENGTH)
  })

  test('refuse un nom déjà pris, à la casse et aux accents près', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await enableTags(admin)
    await createTag(admin.organizationId!, 'Été')

    const response = await client
      .post('/settings/tags')
      .loginAs(admin)
      .form({ name: 'ETE', color: 'sky' })
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('error', 'A tag named “ETE” already exists.')
    assert.lengthOf(await Tag.all(), 1)
  })

  test('un même nom reste libre dans une autre organisation', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const other = await createAdminUser()
    await enableTags(admin)
    await createTag(other.organizationId!, 'Urgent')

    const response = await client
      .post('/settings/tags')
      .loginAs(admin)
      .form({ name: 'Urgent', color: 'sky' })
      .redirects(0)

    response.assertFlashMessage('success', 'Tag created.')
    assert.lengthOf(await Tag.all(), 2)
  })

  test('refuse une couleur hors palette et un nom trop long', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await enableTags(admin)

    for (const form of [
      { name: 'x'.repeat(41), color: 'sky' },
      { name: 'Hivernage', color: 'red' },
      { name: '   ', color: 'sky' },
    ]) {
      const response = await client.post('/settings/tags').loginAs(admin).form(form).redirects(0)
      response.assertStatus(302)
    }
    assert.lengthOf(await Tag.all(), 0)
  })

  test('refuse la création au-delà de la limite par organisation', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await enableTags(admin)
    await Tag.createMany(
      Array.from({ length: TAGS_PER_ORGANIZATION_LIMIT }, (_, index) => ({
        organizationId: admin.organizationId!,
        name: `Tag ${index}`,
        normalizedName: `tag ${index}`,
        color: 'sky' as const,
      }))
    )

    const response = await client
      .post('/settings/tags')
      .loginAs(admin)
      .form({ name: 'Un de trop', color: 'sky' })
      .redirects(0)

    response.assertFlashMessage(
      'error',
      `Limit of ${TAGS_PER_ORGANIZATION_LIMIT} tags reached: delete a tag before creating another one.`
    )
    assert.lengthOf(await Tag.all(), TAGS_PER_ORGANIZATION_LIMIT)
  })

  test('renomme et recolore un tag, garde ses liens', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await enableTags(admin)
    const tag = await createTag(admin.organizationId!, 'Urgent', 'coral')
    await tagItem(admin.organizationId!, tag.id)

    const response = await client
      .put(`/settings/tags/${tag.id}`)
      .loginAs(admin)
      .form({ name: 'Très urgent', color: 'peach' })
      .redirects(0)

    response.assertFlashMessage('success', 'Tag updated.')
    await tag.refresh()
    assert.equal(tag.name, 'Très urgent')
    assert.equal(tag.normalizedName, 'tres urgent')
    assert.equal(tag.color, 'peach')
    assert.lengthOf(await Tagging.query().where('tagId', tag.id), 1)
  })

  test('changer la seule casse de son propre nom est permis', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await enableTags(admin)
    const tag = await createTag(admin.organizationId!, 'urgent')

    const response = await client
      .put(`/settings/tags/${tag.id}`)
      .loginAs(admin)
      .form({ name: 'Urgent', color: 'sky' })
      .redirects(0)

    response.assertFlashMessage('success', 'Tag updated.')
    await tag.refresh()
    assert.equal(tag.name, 'Urgent')
  })

  test('refuse de renommer vers le nom d’un autre tag', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await enableTags(admin)
    await createTag(admin.organizationId!, 'Hivernage')
    const tag = await createTag(admin.organizationId!, 'Urgent')

    const response = await client
      .put(`/settings/tags/${tag.id}`)
      .loginAs(admin)
      .form({ name: 'hivernage', color: 'sky' })
      .redirects(0)

    response.assertFlashMessage('error', 'A tag named “hivernage” already exists.')
    await tag.refresh()
    assert.equal(tag.name, 'Urgent')
  })

  test('le tag d’une autre organisation est introuvable', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const other = await createAdminUser()
    await enableTags(admin)
    const foreign = await createTag(other.organizationId!, 'Autre org')

    const update = await client
      .put(`/settings/tags/${foreign.id}`)
      .loginAs(admin)
      .form({ name: 'Piraté', color: 'sky' })
      .redirects(0)
    update.assertStatus(302)
    update.assertHeader('location', '/settings/tags')
    update.assertFlashMessage('error', 'Tag not found.')

    const destroy = await client.delete(`/settings/tags/${foreign.id}`).loginAs(admin).redirects(0)
    destroy.assertFlashMessage('error', 'Tag not found.')

    await foreign.refresh()
    assert.equal(foreign.name, 'Autre org')
  })

  test('l’admin supprime un tag : ses liens partent avec lui', async ({ client, assert }) => {
    const admin = await createAdminUser()
    await enableTags(admin)
    const tag = await createTag(admin.organizationId!, 'Urgent')
    await tagItem(admin.organizationId!, tag.id)

    const response = await client.delete(`/settings/tags/${tag.id}`).loginAs(admin).redirects(0)

    response.assertFlashMessage('success', 'Tag deleted.')
    assert.isNull(await Tag.find(tag.id))
    assert.lengthOf(await Tagging.all(), 0)
  })

  test('un member ne supprime pas de tag', async ({ client, assert }) => {
    const admin = await createAdminUser()
    const member = await createMemberUser(admin.organizationId!)
    await enableTags(admin)
    const tag = await createTag(admin.organizationId!, 'Urgent')

    const response = await client.delete(`/settings/tags/${tag.id}`).loginAs(member).redirects(0)

    // Écriture refusée par la policy : Inertia reçoit un retour arrière, pas une page 403.
    response.assertStatus(302)
    assert.isNotNull(await Tag.find(tag.id))
  })

  test('un mechanic n’accède pas au catalogue', async ({ client }) => {
    const admin = await createAdminUser()
    const mechanic = await createMechanicUser(admin.organizationId!)
    await enableTags(admin)

    const response = await client.get('/settings/tags').loginAs(mechanic).redirects(0)
    response.assertStatus(403)
  })
})

test.group('TagService.findOrCreateByNames (#1157)', (group) => {
  group.each.setup(() => truncateDb())

  test('reprend les tags connus, crée les autres, fusionne les doublons', async ({ assert }) => {
    const admin = await createAdminUser()
    const existing = await createTag(admin.organizationId!, 'Hivernage', 'mint')

    const tags = await new TagService().findOrCreateByNames(admin.organizationId!, [
      'hivernage',
      '  À commander ',
      'a COMMANDER',
      '',
      'Urgent',
    ])

    assert.deepEqual(
      tags.map((tag) => tag.name),
      ['Hivernage', 'À commander', 'Urgent']
    )
    assert.equal(tags[0].id, existing.id)
    assert.equal(tags[0].color, 'mint')
    assert.lengthOf(await Tag.query().where('organizationId', admin.organizationId!), 3)
  })

  test('ne touche pas au catalogue d’une autre organisation', async ({ assert }) => {
    const admin = await createAdminUser()
    const other = await createAdminUser()
    const foreign = await createTag(other.organizationId!, 'Urgent')

    const tags = await new TagService().findOrCreateByNames(admin.organizationId!, ['Urgent'])

    assert.lengthOf(tags, 1)
    assert.notEqual(tags[0].id, foreign.id)
    assert.equal(tags[0].organizationId, admin.organizationId)
  })

  test('refuse de dépasser la limite par organisation', async ({ assert }) => {
    const admin = await createAdminUser()
    await Tag.createMany(
      Array.from({ length: TAGS_PER_ORGANIZATION_LIMIT }, (_, index) => ({
        organizationId: admin.organizationId!,
        name: `Tag ${index}`,
        normalizedName: `tag ${index}`,
        color: 'sky' as const,
      }))
    )

    await assert.rejects(
      () => new TagService().findOrCreateByNames(admin.organizationId!, ['Tag 1', 'Nouveau']),
      /Tag limit reached/
    )
    const known = await new TagService().findOrCreateByNames(admin.organizationId!, ['TAG 1'])
    assert.equal(known[0].name, 'Tag 1')
  })

  test('une saisie vide ne fait rien', async ({ assert }) => {
    const admin = await createAdminUser()
    assert.deepEqual(await new TagService().findOrCreateByNames(admin.organizationId!, ['  ']), [])
    assert.lengthOf(await Tag.all(), 0)
  })
})
