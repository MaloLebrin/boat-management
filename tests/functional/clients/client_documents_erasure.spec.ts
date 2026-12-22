import { MediaFactory } from '#database/factories/media_factory'
import Client from '#models/client'
import Media from '#models/media'
import Organization from '#models/organization'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { truncateDb } from '#tests/utils/db'
import { test } from '@japa/runner'

const BYTES = 2048

/** Panne Cloudinary pendant l'effacement des documents d'un client (#1236). */
test.group('Client documents erasure when Cloudinary fails (functional)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => () => restoreCloudinary())

  async function setup({ withDocument }: { withDocument: boolean }) {
    const user = await createEnterpriseAdminUser()
    const org = await Organization.findOrFail(user.organizationId!)
    await org.merge({ storageUsedBytes: withDocument ? BYTES : 0 }).save()
    const record = await Client.create({
      organizationId: org.id,
      firstName: 'Bob',
      lastName: 'Dylan',
      status: 'active',
    })
    if (withDocument) {
      await MediaFactory.merge({
        entityType: 'client',
        entityId: record.id,
        organizationId: org.id,
        kind: 'document',
        format: 'pdf',
        bytes: BYTES,
      }).create()
    }
    const documents = () => Media.query().where('entityType', 'client').where('entityId', record.id)
    return { user, org, record, documents }
  }

  test('refuses to anonymize, keeps the document tracked, then succeeds on retry', async ({
    client,
    assert,
  }) => {
    const { user, org, record, documents } = await setup({ withDocument: true })

    swapFakeCloudinary({ failDeleteFolder: true })
    const failed = await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

    failed.assertStatus(302)
    assert.exists(failed.flashMessage('error'))
    await record.refresh()
    await org.refresh()
    assert.isNull(record.anonymizedAt)
    assert.equal(record.firstName, 'Bob')
    assert.lengthOf(await documents(), 1)
    assert.equal(Number(org.storageUsedBytes), BYTES)

    swapFakeCloudinary()
    await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

    await record.refresh()
    await org.refresh()
    assert.isNotNull(record.anonymizedAt)
    assert.lengthOf(await documents(), 0)
    assert.equal(Number(org.storageUsedBytes), 0)
  })

  test('a client without documents is anonymized even if Cloudinary is down', async ({
    client,
    assert,
  }) => {
    const { user, record } = await setup({ withDocument: false })
    swapFakeCloudinary({ failDeleteFolder: true })

    await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

    await record.refresh()
    assert.isNotNull(record.anonymizedAt)
  })

  test('a deleted client leaves its document to the weekly reconciliation', async ({
    client,
    assert,
  }) => {
    const { user, record, documents } = await setup({ withDocument: true })
    swapFakeCloudinary({ failDeleteFolder: true })

    await client.delete(`/clients/${record.id}`).loginAs(user).redirects(0)

    assert.isNull(await Client.find(record.id))
    assert.lengthOf(await documents(), 1)
  })
})
