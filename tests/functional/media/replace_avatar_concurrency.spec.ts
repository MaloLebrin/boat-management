import { test } from '@japa/runner'
import { setTimeout as sleep } from 'node:timers/promises'
import app from '@adonisjs/core/services/app'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import { truncateDb } from '#tests/utils/db'
import Media from '#models/media'
import MediaService from '#services/media_service'
import { createAdminUser } from '#tests/functional/helpers'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'

/**
 * Deux premiers avatars envoyés en même temps (#1060).
 *
 * Sans avatar existant, il n'y a aucune ligne `Media` à verrouiller : les deux
 * transactions ne se voyaient pas et laissaient deux avatars. Le verrou porte
 * donc sur l'utilisateur. Suite `functional` : il faut deux vraies connexions.
 *
 * L'insertion est ralentie par un hook : sans cela, la première transaction
 * peut se terminer avant que la seconde ait ouvert sa connexion, et le test
 * passerait même sans verrou.
 */
async function slowInsert() {
  await sleep(200)
}

test.group('MediaService.replaceAvatar — envois simultanés (#1060)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreCloudinary())

  test('two concurrent first avatars leave a single row and a single file', async ({
    assert,
    cleanup,
  }) => {
    Media.before('create', slowInsert)
    cleanup(() => {
      Media.$hooks.remove('before:create', slowInsert)
    })

    const user = await createAdminUser()
    const cloud = swapFakeCloudinary({ prefix: 'avatar' })
    const service = await app.container.make(MediaService)
    // Le fake Cloudinary n'ouvre jamais le fichier.
    const file = {} as unknown as MultipartFile

    await Promise.all([
      service.replaceAvatar(user, file, 'test/avatar'),
      service.replaceAvatar(user, file, 'test/avatar'),
    ])

    const rows = await Media.query().where('entityType', 'user').where('entityId', user.id)
    assert.lengthOf(rows, 1)
    // L'avatar perdant est retiré de Cloudinary, le gagnant est celui en base.
    assert.lengthOf(cloud.deletedPublicIds, 1)
    assert.notEqual(cloud.deletedPublicIds[0], rows[0].cloudinaryPublicId)
  })
})
