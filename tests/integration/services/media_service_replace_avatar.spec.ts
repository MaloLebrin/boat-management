import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import Media from '#models/media'
import type User from '#models/user'
import MediaService from '#services/media_service'
import { UserFactory } from '#database/factories/user_factory'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'

/**
 * `replaceAvatar` et Cloudinary (#1060).
 *
 * Cloudinary n'est pas annulé par un rollback. L'ancien fichier était supprimé
 * **dans** la transaction, avant l'envoi du nouveau : un envoi en échec
 * ramenait la base en arrière, mais l'image n'existait plus — la ligne `Media`
 * pointait dans le vide. Désormais : envoi, transaction, puis suppression.
 */

const FOLDER = 'test/users/avatar'
const OLD_PUBLIC_ID = 'old-avatar'
// Le fake Cloudinary n'ouvre jamais le fichier.
const FILE = {} as unknown as MultipartFile

async function seedUserWithAvatar() {
  const user = await UserFactory.with('organization').create()
  const media = await Media.create({
    entityType: 'user',
    entityId: user.id,
    organizationId: user.organizationId,
    kind: 'photo',
    cloudinaryPublicId: OLD_PUBLIC_ID,
    secureUrl: `https://res.cloudinary.com/${OLD_PUBLIC_ID}.jpg`,
    originalFilename: 'old',
    format: 'jpg',
    bytes: 512,
    width: 100,
    height: 100,
    position: 0,
    caption: null,
    uploadedById: user.id,
  })
  return { user, media }
}

function avatarsOf(user: User) {
  return Media.query().where('entityType', 'user').where('entityId', user.id).orderBy('id', 'asc')
}

async function failAvatarInsert() {
  throw new Error('insert failed')
}

test.group('MediaService.replaceAvatar (#1060)', (group) => {
  group.each.teardown(() => restoreCloudinary())

  test('a failed upload leaves the previous avatar untouched, in base and on Cloudinary', async ({
    assert,
  }) => {
    const { user, media } = await seedUserWithAvatar()
    const cloud = swapFakeCloudinary({ failUploadAt: 1 })
    const service = await app.container.make(MediaService)

    await assert.rejects(
      () => service.replaceAvatar(user, FILE, FOLDER),
      'Cloudinary upload failed'
    )

    const rows = await avatarsOf(user)
    assert.deepEqual(
      rows.map((row) => row.id),
      [media.id]
    )
    assert.equal(rows[0].cloudinaryPublicId, OLD_PUBLIC_ID)
    assert.deepEqual(cloud.deletedPublicIds, [])
  })

  test('a rolled back transaction keeps the previous avatar and removes the new upload', async ({
    assert,
    cleanup,
  }) => {
    const { user, media } = await seedUserWithAvatar()
    const cloud = swapFakeCloudinary({ prefix: 'new-avatar' })
    const service = await app.container.make(MediaService)
    Media.before('create', failAvatarInsert)
    cleanup(() => {
      Media.$hooks.remove('before:create', failAvatarInsert)
    })

    await assert.rejects(() => service.replaceAvatar(user, FILE, FOLDER), 'insert failed')

    const rows = await avatarsOf(user)
    assert.deepEqual(
      rows.map((row) => row.id),
      [media.id]
    )
    // Seul le fichier qu'on venait d'envoyer est retiré — jamais l'ancien.
    assert.deepEqual(cloud.deletedPublicIds, ['new-avatar-0'])
  })

  test('a successful replacement swaps the row, then deletes the previous file', async ({
    assert,
  }) => {
    const { user } = await seedUserWithAvatar()
    const cloud = swapFakeCloudinary({ prefix: 'new-avatar' })
    const service = await app.container.make(MediaService)

    const created = await service.replaceAvatar(user, FILE, FOLDER)

    const rows = await avatarsOf(user)
    assert.deepEqual(
      rows.map((row) => row.id),
      [created.id]
    )
    assert.equal(created.cloudinaryPublicId, 'new-avatar-0')
    assert.deepEqual(cloud.uploadedFolders, [FOLDER])
    assert.deepEqual(cloud.deletedPublicIds, [OLD_PUBLIC_ID])
  })

  test('a first avatar is created without any Cloudinary deletion', async ({ assert }) => {
    const user = await UserFactory.with('organization').create()
    const cloud = swapFakeCloudinary({ prefix: 'first-avatar' })
    const service = await app.container.make(MediaService)

    const created = await service.replaceAvatar(user, FILE, FOLDER)

    assert.equal(created.entityId, user.id)
    assert.deepEqual(cloud.deletedPublicIds, [])
  })

  test('a failed cleanup of the previous file does not undo the replacement', async ({
    assert,
  }) => {
    const { user } = await seedUserWithAvatar()
    swapFakeCloudinary({ prefix: 'new-avatar', failDeleteFor: [OLD_PUBLIC_ID] })
    const service = await app.container.make(MediaService)

    const created = await service.replaceAvatar(user, FILE, FOLDER)

    const rows = await avatarsOf(user)
    assert.deepEqual(
      rows.map((row) => row.id),
      [created.id]
    )
  })
})
