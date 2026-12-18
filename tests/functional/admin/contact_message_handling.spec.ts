import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { randomUUID } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import ContactMessage from '#models/contact_message'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import type {
  AdminActionRow,
  AdminContactMessageAction,
  AdminContactMessageDetail,
  AdminContactMessagesPaginated,
  PlatformAdminActionMetadata,
} from '#shared/types/admin'
import type { ContactMessageStatus } from '#shared/types/contact'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Traitement des messages de contact au back-office plateforme (#1136) :
 * statut `new` / `handled` / `archived`, filtre de la liste (non archivés par
 * défaut), actions de la fiche tracées au journal des actions admin (#1127).
 */

interface JournalRow {
  admin_user_id: number
  action: string
  target_type: string
  target_id: string
  organization_id: number | null
  metadata: PlatformAdminActionMetadata
  ip_address: string | null
}

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

async function createMessage(status: ContactMessageStatus = 'new'): Promise<ContactMessage> {
  return ContactMessage.create({
    subject: 'demo',
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: `ada-${randomUUID()}@example.test`,
    message: 'Bonjour',
    locale: 'fr',
    status,
  })
}

function act(client: ApiClient, id: string, action: AdminContactMessageAction | string) {
  return client
    .patch(`/admin/contact-messages/${id}/status`)
    .form({ action })
    .header('referer', `/admin/contact-messages/${id}`)
    .redirects(0)
}

async function journal(): Promise<JournalRow[]> {
  return db
    .from('platform_admin_actions')
    .select(
      'admin_user_id',
      'action',
      'target_type',
      'target_id',
      'organization_id',
      'metadata',
      'ip_address'
    )
    .orderBy('id', 'asc')
}

async function listIds(
  client: ApiClient,
  admin: User,
  qs: Record<string, string> = {}
): Promise<string[]> {
  const response = await client.get('/admin/contact-messages').qs(qs).loginAs(admin).withInertia()
  const messages = response.inertiaProps.messages as AdminContactMessagesPaginated
  return messages.data.map((row) => row.id)
}

test.group('Admin — messages de contact : statut et filtre (#1136)', (group) => {
  group.each.setup(() => truncateDb())

  test('l’objet de réponse suit la langue de l’expéditeur, pas celle de l’admin', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const replySubject = async (locale: string) => {
      const message = await createMessage()
      await ContactMessage.query().where('id', message.id).update({ locale, subject: 'pricing' })
      const response = await client
        .get(`/admin/contact-messages/${message.id}`)
        .loginAs(admin)
        .withInertia()
      return (response.inertiaProps.message as AdminContactMessageDetail).replySubject
    }

    assert.equal(await replySubject('en'), 'Re: Pricing — FleetAi')
    assert.equal(await replySubject('fr'), 'Re : Tarifs — FleetAi')
    // Locale hors de l'app : repli sur la locale par défaut.
    assert.equal(await replySubject('de'), 'Re : Tarifs — FleetAi')
  })

  test('un nouveau message part en `new`, sans clôture', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage()

    const response = await client
      .get(`/admin/contact-messages/${message.id}`)
      .loginAs(admin)
      .withInertia()
    const detail = response.inertiaProps.message as AdminContactMessageDetail
    assert.containsSubset(detail, { status: 'new', handledAt: null, handledByEmail: null })
  })

  test('par défaut, la liste écarte les archivés ; `all` les y remet', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const fresh = await createMessage('new')
    const handled = await createMessage('handled')
    const archived = await createMessage('archived')

    assert.sameMembers(await listIds(client, admin), [fresh.id, handled.id])
    assert.sameMembers(await listIds(client, admin, { status: 'all' }), [
      fresh.id,
      handled.id,
      archived.id,
    ])
    assert.deepEqual(await listIds(client, admin, { status: 'new' }), [fresh.id])
    assert.deepEqual(await listIds(client, admin, { status: 'handled' }), [handled.id])
    assert.deepEqual(await listIds(client, admin, { status: 'archived' }), [archived.id])
  })

  test('la ligne de la liste porte son statut', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await createMessage('handled')

    const response = await client.get('/admin/contact-messages').loginAs(admin).withInertia()
    const messages = response.inertiaProps.messages as AdminContactMessagesPaginated
    assert.equal(messages.data[0].status, 'handled')
  })
})

test.group('Admin — messages de contact : actions (#1136)', (group) => {
  group.each.setup(() => truncateDb())

  test('marquer traité : statut, clôture et trace au journal', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage()

    const response = await act(client, message.id, 'handle').loginAs(admin)
    response.assertStatus(302)
    response.assertFlashMessage('success', 'Message marked as handled.')

    await message.refresh()
    assert.equal(message.status, 'handled')
    assert.equal(message.handledBy, admin.id)
    assert.isNotNull(message.handledAt)

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.containsSubset(rows[0], {
      admin_user_id: admin.id,
      action: 'contactMessageHandled',
      target_type: 'contactMessage',
      target_id: message.id,
      organization_id: null,
      metadata: { before: 'new', after: 'handled' },
    })

    const show = await client
      .get(`/admin/contact-messages/${message.id}`)
      .loginAs(admin)
      .withInertia()
    const detail = show.inertiaProps.message as AdminContactMessageDetail
    assert.equal(detail.handledByEmail, admin.email)
    assert.isString(detail.handledAt)
  })

  test('archiver un message traité garde sa première clôture', async ({ client, assert }) => {
    const first = await createPlatformAdmin()
    const second = await createPlatformAdmin()
    const message = await createMessage()

    await act(client, message.id, 'handle').loginAs(first)
    await message.refresh()
    const handledAt = message.handledAt?.toISO()

    const response = await act(client, message.id, 'archive').loginAs(second)
    response.assertStatus(302)
    response.assertFlashMessage('success', 'Message archived.')

    await message.refresh()
    assert.equal(message.status, 'archived')
    assert.equal(message.handledBy, first.id)
    assert.equal(message.handledAt?.toISO(), handledAt)

    const rows = await journal()
    assert.deepEqual(
      rows.map((row) => [row.action, row.admin_user_id, row.metadata]),
      [
        ['contactMessageHandled', first.id, { before: 'new', after: 'handled' }],
        ['contactMessageArchived', second.id, { before: 'handled', after: 'archived' }],
      ]
    )
  })

  test('archiver un message à traiter le clôt aussi', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage()

    await act(client, message.id, 'archive').loginAs(admin)

    await message.refresh()
    assert.equal(message.status, 'archived')
    assert.equal(message.handledBy, admin.id)
    assert.isNotNull(message.handledAt)
  })

  test('rouvrir remet `new` et efface la clôture', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage()
    await act(client, message.id, 'archive').loginAs(admin)

    const response = await act(client, message.id, 'reopen').loginAs(admin)
    response.assertStatus(302)
    response.assertFlashMessage('success', 'Message reopened.')

    await message.refresh()
    assert.equal(message.status, 'new')
    assert.isNull(message.handledBy)
    assert.isNull(message.handledAt)
    const rows = await journal()
    assert.deepEqual(rows.at(-1)?.metadata, { before: 'archived', after: 'new' })
    assert.equal(rows.at(-1)?.action, 'contactMessageReopened')
  })

  test('une action sans effet est refusée, sans trace au journal', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage('handled')

    const response = await act(client, message.id, 'handle').loginAs(admin)
    response.assertStatus(302)
    response.assertFlashMessage('error', 'This message is already in that state.')

    await message.refresh()
    assert.equal(message.status, 'handled')
    assert.lengthOf(await journal(), 0)
  })

  test('une action inconnue est refusée par la validation', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage()

    const response = await act(client, message.id, 'delete').loginAs(admin)
    response.assertStatus(302)

    await message.refresh()
    assert.equal(message.status, 'new')
    assert.lengthOf(await journal(), 0)
  })

  test('message absent : retour à la liste avec un message', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await act(client, randomUUID(), 'handle').loginAs(admin)
    response.assertStatus(302)
    assert.equal(response.header('location'), '/admin/contact-messages')
    response.assertFlashMessage('error', 'Contact message not found.')
    assert.lengthOf(await journal(), 0)
  })

  test('404 pour un anonyme et pour un admin d’organisation', async ({ client, assert }) => {
    const message = await createMessage()
    const anonymous = await act(client, message.id, 'handle')
    anonymous.assertStatus(404)

    const orgAdmin = await createAdminUser('enterprise')
    const forbidden = await act(client, message.id, 'handle').loginAs(orgAdmin)
    forbidden.assertStatus(404)

    await message.refresh()
    assert.equal(message.status, 'new')
    assert.lengthOf(await journal(), 0)
  })

  test('le journal nomme la cible et renvoie vers la fiche', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage()
    await act(client, message.id, 'handle').loginAs(admin)

    const response = await client.get('/admin/actions').loginAs(admin).withInertia()
    const actions = response.inertiaProps.actions as { data: AdminActionRow[] }
    assert.containsSubset(actions.data[0], {
      action: 'contactMessageHandled',
      targetType: 'contactMessage',
      targetId: message.id,
      targetLabel: `Message ${message.id.slice(0, 8)}`,
    })

    const filtered = await client
      .get('/admin/actions')
      .qs({ action: 'contactMessageHandled' })
      .loginAs(admin)
      .withInertia()
    assert.lengthOf((filtered.inertiaProps.actions as { data: AdminActionRow[] }).data, 1)
  })
})
