import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import ContactMessage from '#models/contact_message'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import {
  ADMIN_CONTACT_MESSAGE_EXCERPT_LENGTH,
  ADMIN_CONTACT_MESSAGES_PER_PAGE,
  ADMIN_DASHBOARD_RECENT_DAYS,
} from '#shared/constants/admin'
import type {
  AdminContactMessageDetail,
  AdminContactMessageFilters,
  AdminContactMessagesPaginated,
} from '#shared/types/admin'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Écran Messages de contact du back-office plateforme (#1125) : liste et fiche
 * en lecture seule, réservées aux comptes `is_platform_admin` (404 pour tout
 * autre). L'adresse IP n'est jamais servie.
 */

const DEFAULT_FILTERS: AdminContactMessageFilters = {
  q: '',
  subject: '',
  period: '',
  status: '',
  page: 1,
}

const ROW_KEYS = [
  'id',
  'subject',
  'firstName',
  'lastName',
  'email',
  'organization',
  'excerpt',
  'status',
  'createdAt',
]

const DETAIL_KEYS = [
  'id',
  'subject',
  'firstName',
  'lastName',
  'email',
  'organization',
  'fleetSize',
  'message',
  'locale',
  'status',
  'handledAt',
  'handledByEmail',
  'replySubject',
  'createdAt',
]

const IP = '203.0.113.42'

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

async function createMessage(
  overrides: Parameters<typeof ContactMessage.create>[0] = {}
): Promise<ContactMessage> {
  return ContactMessage.create({
    subject: 'demo',
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: `ada-${randomUUID()}@example.test`,
    organization: null,
    fleetSize: null,
    message: 'Bonjour, je voudrais une démo.',
    locale: 'fr',
    ipAddress: IP,
    ...overrides,
  })
}

async function list(
  client: ApiClient,
  admin: User,
  qs: Record<string, string | number> = {}
): Promise<AdminContactMessagesPaginated> {
  const response = await client.get('/admin/contact-messages').qs(qs).loginAs(admin).withInertia()
  return response.inertiaProps.messages as AdminContactMessagesPaginated
}

test.group('Admin — messages de contact : accès (#1125)', (group) => {
  group.each.setup(() => truncateDb())

  for (const path of ['/admin/contact-messages', `/admin/contact-messages/${randomUUID()}`]) {
    test(`${path} : 404 pour un anonyme, sans redirection vers /login`, async ({ client }) => {
      const response = await client.get(path).redirects(0)
      response.assertStatus(404)
    })

    test(`${path} : 404 pour un admin d’organisation`, async ({ client }) => {
      const orgAdmin = await createAdminUser('enterprise')
      const response = await client.get(path).loginAs(orgAdmin).redirects(0)
      response.assertStatus(404)
    })
  }

  test('un admin plateforme voit la liste', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get('/admin/contact-messages').loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/contact_messages/index')
    assert.deepEqual(response.inertiaProps.filters as AdminContactMessageFilters, DEFAULT_FILTERS)
  })
})

test.group('Admin — messages de contact : liste (#1125)', (group) => {
  group.each.setup(() => truncateDb())

  test('rend expéditeur, sujet, organisation et aperçu, sans adresse IP', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const long = 'x'.repeat(ADMIN_CONTACT_MESSAGE_EXCERPT_LENGTH + 50)
    const message = await createMessage({
      subject: 'pricing',
      email: 'ada@marina.test',
      organization: 'Marina Bleue',
      message: long,
    })

    const { data, meta } = await list(client, admin)

    assert.equal(meta.total, 1)
    assert.sameMembers(Object.keys(data[0]), ROW_KEYS)
    assert.containsSubset(data[0], {
      id: message.id,
      subject: 'pricing',
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@marina.test',
      organization: 'Marina Bleue',
    })
    assert.lengthOf(data[0].excerpt, ADMIN_CONTACT_MESSAGE_EXCERPT_LENGTH)
    assert.isTrue(DateTime.fromISO(data[0].createdAt).isValid)
    assert.notInclude(JSON.stringify(data), IP)
  })

  test('recherche par e-mail, nom complet ou organisation, `%` échappé', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const byEmail = await createMessage({ email: 'skipper@voiles.test' })
    const byName = await createMessage({ firstName: 'Grace', lastName: 'Hopper' })
    const byOrg = await createMessage({ organization: 'Chantier 100% Bois' })

    const ids = async (q: string) => {
      const { data } = await list(client, admin, { q })
      return data.map((row) => row.id)
    }

    assert.deepEqual(await ids('SKIPPER@'), [byEmail.id])
    assert.deepEqual(await ids('grace hop'), [byName.id])
    assert.deepEqual(await ids('hopper grace'), [byName.id])
    assert.deepEqual(await ids('100%'), [byOrg.id])
    assert.deepEqual(await ids('0%'), [byOrg.id])
    assert.deepEqual(await ids('%'), [byOrg.id])
    assert.deepEqual(await ids('_'), [])
  })

  test('filtre par sujet ; un sujet inconnu est ignoré', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const demo = await createMessage({ subject: 'demo' })
    const partnership = await createMessage({ subject: 'partnership' })

    const filtered = await list(client, admin, { subject: 'partnership' })
    assert.deepEqual(
      filtered.data.map((row) => row.id),
      [partnership.id]
    )

    const response = await client
      .get('/admin/contact-messages')
      .qs({ subject: 'spam', period: 'forever', status: 'deleted', page: 'abc' })
      .loginAs(admin)
      .withInertia()
    assert.deepEqual(response.inertiaProps.filters as AdminContactMessageFilters, DEFAULT_FILTERS)
    const all = response.inertiaProps.messages as AdminContactMessagesPaginated
    assert.sameMembers(
      all.data.map((row) => row.id),
      [demo.id, partnership.id]
    )
  })

  test('période `recent` : les messages de la fenêtre du tableau de bord', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const recent = await createMessage({
      createdAt: DateTime.now().minus({ days: ADMIN_DASHBOARD_RECENT_DAYS - 1 }),
    })
    const old = await createMessage({
      createdAt: DateTime.now().minus({ days: ADMIN_DASHBOARD_RECENT_DAYS + 1 }),
    })

    const response = await client
      .get('/admin/contact-messages')
      .qs({ period: 'recent' })
      .loginAs(admin)
      .withInertia()
    const filtersProp = response.inertiaProps.filters as AdminContactMessageFilters
    assert.equal(filtersProp.period, 'recent')
    const { data, meta } = response.inertiaProps.messages as AdminContactMessagesPaginated
    assert.equal(meta.total, 1)
    assert.deepEqual(
      data.map((row) => row.id),
      [recent.id]
    )

    const all = await list(client, admin)
    assert.sameMembers(
      all.data.map((row) => row.id),
      [recent.id, old.id]
    )
  })

  test('une page au-delà de la dernière rend la dernière page', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage()

    const response = await client
      .get('/admin/contact-messages')
      .qs({ page: 5 })
      .loginAs(admin)
      .withInertia()
    const { data, meta } = response.inertiaProps.messages as AdminContactMessagesPaginated
    assert.equal(meta.currentPage, 1)
    assert.deepEqual(
      data.map((row) => row.id),
      [message.id]
    )
    assert.equal((response.inertiaProps.filters as AdminContactMessageFilters).page, 1)

    await ContactMessage.query().delete()
    const empty = await list(client, admin, { page: 5 })
    assert.equal(empty.meta.total, 0)
    assert.lengthOf(empty.data, 0)
  })

  test('pagine, les plus récents d’abord', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const base = DateTime.now().minus({ days: 1 })
    const created: ContactMessage[] = []
    for (let i = 0; i <= ADMIN_CONTACT_MESSAGES_PER_PAGE; i++) {
      created.push(await createMessage({ createdAt: base.plus({ minutes: i }) }))
    }
    const newest = created.at(-1)!
    const oldest = created[0]

    const page1 = await list(client, admin)
    assert.equal(page1.meta.total, ADMIN_CONTACT_MESSAGES_PER_PAGE + 1)
    assert.equal(page1.meta.lastPage, 2)
    assert.lengthOf(page1.data, ADMIN_CONTACT_MESSAGES_PER_PAGE)
    assert.equal(page1.data[0].id, newest.id)

    const page2 = await list(client, admin, { page: 2 })
    assert.deepEqual(
      page2.data.map((row) => row.id),
      [oldest.id]
    )
  })
})

test.group('Admin — messages de contact : fiche (#1125)', (group) => {
  group.each.setup(() => truncateDb())

  test('rend le message complet, sans adresse IP', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const message = await createMessage({
      subject: 'migration',
      organization: 'Marina Bleue',
      fleetSize: '5-20',
      message: 'Ligne 1\nLigne 2',
      locale: 'en',
    })

    const response = await client
      .get(`/admin/contact-messages/${message.id}`)
      .loginAs(admin)
      .withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/contact_messages/show')
    const detail = response.inertiaProps.message as AdminContactMessageDetail
    assert.sameMembers(Object.keys(detail), DETAIL_KEYS)
    assert.containsSubset(detail, {
      id: message.id,
      subject: 'migration',
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: message.email,
      organization: 'Marina Bleue',
      fleetSize: '5-20',
      message: 'Ligne 1\nLigne 2',
      locale: 'en',
    })
    assert.notInclude(JSON.stringify(response.inertiaProps), IP)
  })

  test('message absent : retour à la liste avec un message', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await client
      .get(`/admin/contact-messages/${randomUUID()}`)
      .loginAs(admin)
      .redirects(0)
    response.assertStatus(302)
    assert.equal(response.header('location'), '/admin/contact-messages')
    response.assertFlashMessage('error', 'Contact message not found.')
  })

  test('identifiant qui n’est pas un uuid : 404, sans requête en base', async ({ client }) => {
    const admin = await createPlatformAdmin()
    const response = await client
      .get('/admin/contact-messages/not-a-uuid')
      .loginAs(admin)
      .redirects(0)
    response.assertStatus(404)
  })
})
