import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import i18nManager from '@adonisjs/i18n/services/main'
import db from '@adonisjs/lucid/services/db'
import PlatformAnnouncement from '#models/platform_announcement'
import type User from '#models/user'
import PlatformAnnouncementService from '#services/platform_announcement_service'
import { UserFactory } from '#database/factories/user_factory'
import type {
  AdminActionRow,
  AdminAnnouncementRow,
  AdminAnnouncementsPaginated,
  PlatformAdminActionMetadata,
} from '#shared/types/admin'
import type {
  AnnouncementReader,
  AnnouncementsSharedProps,
  AnnouncementStatus,
} from '#shared/types/announcement'
import type { PlanTier } from '#shared/types/plan'
import {
  createPlatformAdmin as createSupportAdmin,
  createTarget,
  stateFor,
} from '#tests/functional/admin/impersonation_helpers'
import {
  createAdminUser,
  createBoatOwnerUser,
  createMechanicUser,
  createStarterAdminUser,
} from '#tests/functional/helpers'
import { swapStripeBackOffice } from '#tests/support/stripe_back_office'
import { truncateDb } from '#tests/utils/db'

/**
 * Annonces plateforme (#1364) : écrans du back-office, trace au journal, et
 * bandeau reçu par l'app connectée selon les dates, le plan, le rôle et la langue.
 */

const flash = (key: string) => i18nManager.locale('en').t(`flash.admin.announcements.${key}`)

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

const now = () => DateTime.now().startOf('minute')
const input = (date: DateTime) => date.setZone('Europe/Paris').toFormat(`yyyy-MM-dd'T'HH:mm`)

function announce(attributes: Partial<PlatformAnnouncement> = {}): Promise<PlatformAnnouncement> {
  return PlatformAnnouncement.create({
    kind: 'maintenance',
    audience: 'all',
    messageFr: 'Coupure dimanche.',
    messageEn: 'Outage on Sunday.',
    startsAt: now().minus({ hours: 1 }),
    endsAt: now().plus({ hours: 1 }),
    ...attributes,
  })
}

function body(over: Record<string, string> = {}): Record<string, string> {
  return {
    kind: 'feature',
    audience: 'pro',
    messageFr: 'Nouvel export.',
    messageEn: 'New export.',
    startsAt: input(now().plus({ days: 1 })),
    endsAt: input(now().plus({ days: 2 })),
    ...over,
  }
}

function send(
  client: ApiClient,
  method: 'post' | 'put' | 'delete',
  path: string,
  form: Record<string, string> = {}
) {
  return client[method](`/admin/announcements${path}`)
    .header('Accept-Language', 'en')
    .header('referer', '/admin/announcements/create')
    .form(form)
    .redirects(0)
}

interface JournalRow {
  action: string
  target_type: string
  target_id: string
  organization_id: number | null
  metadata: PlatformAdminActionMetadata
}

const journal = (): Promise<JournalRow[]> =>
  db
    .from('platform_admin_actions')
    .select('action', 'target_type', 'target_id', 'organization_id', 'metadata')
    .orderBy('id', 'asc')

async function list(client: ApiClient, admin: User, qs: Record<string, string> = {}) {
  const response = await client.get('/admin/announcements').qs(qs).loginAs(admin).withInertia()
  return response.inertiaProps.announcements as AdminAnnouncementsPaginated
}

/** Prop reçue par l'app connectée, sur un écran ouvert à tous les rôles. */
async function banner(client: ApiClient, user: User): Promise<AnnouncementsSharedProps> {
  const response = await client.get('/settings/me').loginAs(user).withInertia()
  response.assertStatus(200)
  return response.inertiaProps.platformAnnouncements as AnnouncementsSharedProps
}

test.group('Admin — annonces plateforme : écrans et écritures (#1364)', (group) => {
  group.each.setup(() => truncateDb())

  for (const [method, path] of [
    ['get', ''],
    ['get', '/create'],
    ['post', ''],
    ['get', '/:id/edit'],
    ['put', '/:id'],
    ['delete', '/:id'],
  ] as const) {
    test(`${method} /admin/announcements${path} : 404 pour un anonyme et un admin d’organisation`, async ({
      client,
      assert,
    }) => {
      const existing = await announce()
      const orgAdmin = await createAdminUser('enterprise')
      const url = `/admin/announcements${path.replace(':id', String(existing.id))}`

      const anonymous = await client[method](url).form(body()).redirects(0)
      anonymous.assertStatus(404)
      const asOrgAdmin = await client[method](url).form(body()).loginAs(orgAdmin).redirects(0)
      asOrgAdmin.assertStatus(404)

      const rows = await PlatformAnnouncement.all()
      assert.deepEqual(
        rows.map((row) => row.messageFr),
        ['Coupure dimanche.']
      )
      assert.lengthOf(await journal(), 0)
    })
  }

  test('les trois écrans s’ouvrent', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const row = await announce()
    const index = await client.get('/admin/announcements').loginAs(admin).withInertia()
    index.assertInertiaComponent('admin/announcements/index')
    // La liste ne doit pas écraser la prop partagée du bandeau.
    assert.lengthOf(index.inertiaProps.platformAnnouncements as AnnouncementsSharedProps, 1)
    const create = await client.get('/admin/announcements/create').loginAs(admin).withInertia()
    create.assertInertiaComponent('admin/announcements/create')
    const edit = await client
      .get(`/admin/announcements/${row.id}/edit`)
      .loginAs(admin)
      .withInertia()
    edit.assertInertiaComponent('admin/announcements/edit')
  })

  test('créer : annonce enregistrée et consignée au journal', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const long = 'é'.repeat(280)
    const response = await send(client, 'post', '', body({ messageFr: long })).loginAs(admin)
    response.assertStatus(302)
    response.assertHeader('location', '/admin/announcements')
    response.assertFlashMessage('success', flash('created'))

    const created = await PlatformAnnouncement.firstOrFail()
    assert.containsSubset(created.serialize(), {
      kind: 'feature',
      audience: 'pro',
      messageFr: long,
      messageEn: 'New export.',
    })
    const [entry] = await journal()
    assert.containsSubset(entry, {
      action: 'announcementCreated',
      target_type: 'announcement',
      target_id: String(created.id),
      organization_id: null,
    })
    assert.isNull(entry.metadata.before)
    assert.equal(entry.metadata.after, `${'é'.repeat(59)}…`)
    assert.equal(DateTime.fromISO(entry.metadata.expiresAt!).toMillis(), created.endsAt.toMillis())
  })

  test('les heures saisies sont celles de Paris, été comme hiver', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const year = now().year + 1
    await send(
      client,
      'post',
      '',
      body({ startsAt: `${year}-01-15T22:00`, endsAt: `${year}-07-15T22:00` })
    ).loginAs(admin)

    const created = await PlatformAnnouncement.firstOrFail()
    assert.equal(created.startsAt.toUTC().toFormat('MM-dd HH:mm'), '01-15 21:00')
    assert.equal(created.endsAt.toUTC().toFormat('MM-dd HH:mm'), '07-15 20:00')

    // Relues telles que saisies, dans la liste comme dans le formulaire.
    const { data } = await list(client, admin)
    assert.equal(data[0].startsAt, `${year}-01-15T22:00`)
    const edit = await client
      .get(`/admin/announcements/${created.id}/edit`)
      .loginAs(admin)
      .withInertia()
    assert.equal(
      (edit.inertiaProps.announcement as AdminAnnouncementRow).endsAt,
      `${year}-07-15T22:00`
    )
  })

  const start = input(now().plus({ days: 1 }))
  const refusals: Array<[string, Record<string, string>, string, string?]> = [
    [
      'fin avant le début',
      { endsAt: input(now().plus({ hours: 2 })) },
      'endsAt',
      'The end must be after the start.',
    ],
    [
      'fin égale au début',
      { startsAt: start, endsAt: start },
      'endsAt',
      'The end must be after the start.',
    ],
    [
      'fin déjà passée',
      { startsAt: input(now().minus({ days: 2 })), endsAt: input(now().minus({ days: 1 })) },
      'endsAt',
      'The end is already past.',
    ],
    ['date impossible', { startsAt: '2027-02-31T10:00' }, 'startsAt'],
    ['date sans heure', { endsAt: '2099-01-01' }, 'endsAt'],
    ['anglais manquant', { messageEn: '   ' }, 'messageEn'],
    ['français manquant', { messageFr: '' }, 'messageFr'],
    ['message trop long', { messageFr: 'a'.repeat(281) }, 'messageFr'],
    ['type inconnu', { kind: 'promo' }, 'kind'],
    ['plan inconnu', { audience: 'gold' }, 'audience'],
  ]
  for (const [title, over, field, message] of refusals) {
    test(`création refusée : ${title}`, async ({ client, assert }) => {
      const admin = await createPlatformAdmin()
      const response = await send(client, 'post', '', body(over)).loginAs(admin)
      response.assertStatus(302)
      const errors = response.flashMessage('inputErrorsBag') as Record<string, string[]>
      assert.deepEqual(Object.keys(errors), [field])
      if (message) assert.deepEqual(errors[field], [message])
      assert.lengthOf(await PlatformAnnouncement.all(), 0)
      assert.lengthOf(await journal(), 0)
    })
  }

  test('modifier : une fin passée arrête l’annonce, seuls les champs changés sont tracés', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const row = await announce()
    const response = await send(client, 'put', `/${row.id}`, {
      kind: row.kind,
      audience: 'pro',
      messageFr: row.messageFr,
      messageEn: row.messageEn,
      startsAt: input(row.startsAt),
      endsAt: input(now().minus({ minutes: 5 })),
    }).loginAs(admin)
    response.assertFlashMessage('success', flash('updated'))

    const { data } = await list(client, admin)
    assert.equal(data[0].status, 'ended')
    const [entry] = await journal()
    assert.equal(entry.action, 'announcementUpdated')
    assert.deepEqual(entry.metadata.fields, ['audience', 'endsAt'])
    assert.equal(entry.metadata.before, 'Coupure dimanche.')
  })

  test('modifier sans rien changer est refusé, sans trace', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const row = await announce()
    const response = await send(client, 'put', `/${row.id}`, {
      kind: row.kind,
      audience: row.audience,
      messageFr: row.messageFr,
      messageEn: row.messageEn,
      startsAt: input(row.startsAt),
      endsAt: input(row.endsAt),
    }).loginAs(admin)
    response.assertFlashMessage('error', flash('unchanged'))
    const updatedAt = row.updatedAt.toMillis()
    await row.refresh()
    assert.equal(row.updatedAt.toMillis(), updatedAt)
    assert.lengthOf(await journal(), 0)
  })

  test('supprimer : le journal garde l’extrait et reste lisible', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const row = await announce()
    const response = await send(client, 'delete', `/${row.id}`).loginAs(admin)
    response.assertHeader('location', '/admin/announcements')
    response.assertFlashMessage('success', flash('deleted'))
    assert.isNull(await PlatformAnnouncement.find(row.id))

    const page = await client
      .get('/admin/actions')
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .withInertia()
    const [entry] = (page.inertiaProps.actions as { data: AdminActionRow[] }).data
    assert.containsSubset(entry, {
      action: 'announcementDeleted',
      targetLabel: `Announcement ${row.id}`,
      metadata: { before: 'Coupure dimanche.', after: null },
    })
  })

  test('annonce absente : retour à la liste avec un message', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    for (const id of ['999', '99999999999']) {
      const edit = await client
        .get(`/admin/announcements/${id}/edit`)
        .header('Accept-Language', 'en')
        .loginAs(admin)
        .redirects(0)
      edit.assertHeader('location', '/admin/announcements')
      edit.assertFlashMessage('error', flash('notFound'))
      const update = await send(client, 'put', `/${id}`, body()).loginAs(admin)
      update.assertFlashMessage('error', flash('notFound'))
      const remove = await send(client, 'delete', `/${id}`).loginAs(admin)
      remove.assertFlashMessage('error', flash('notFound'))
    }
    assert.lengthOf(await journal(), 0)
  })

  test('liste : statuts, filtre, ordre et page au-delà de la dernière', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const ended = await announce({
      startsAt: now().minus({ days: 3 }),
      endsAt: now().minus({ days: 2 }),
    })
    const active = await announce()
    const scheduled = await announce({
      startsAt: now().plus({ days: 1 }),
      endsAt: now().plus({ days: 2 }),
    })

    const all = await list(client, admin, { page: '9', status: 'inconnu' })
    assert.equal(all.meta.currentPage, 1)
    assert.deepEqual(
      all.data.map((row) => [row.id, row.status]),
      [
        [scheduled.id, 'scheduled'],
        [active.id, 'active'],
        [ended.id, 'ended'],
      ]
    )
    const byStatus: Array<[AnnouncementStatus, number]> = [
      ['scheduled', scheduled.id],
      ['active', active.id],
      ['ended', ended.id],
    ]
    for (const [status, id] of byStatus) {
      const filtered = await list(client, admin, { status })
      assert.deepEqual(
        filtered.data.map((row) => row.id),
        [id]
      )
    }
  })

  test('la base refuse une fin qui ne suit pas le début', async ({ assert }) => {
    const at = now()
    await assert.rejects(() => announce({ startsAt: at, endsAt: at }))
  })
})

test.group('Annonces plateforme : bandeau de l’app connectée (#1364)', (group) => {
  group.each.setup(() => truncateDb())

  test('seule l’annonce en cours est envoyée, sans cible ni dates', async ({ client, assert }) => {
    const user = await createAdminUser('pro')
    await announce({ startsAt: now().minus({ days: 2 }), endsAt: now().minus({ days: 1 }) })
    await announce({ startsAt: now().plus({ days: 1 }), endsAt: now().plus({ days: 2 }) })
    const active = await announce()

    assert.deepEqual(await banner(client, user), [
      {
        key: `${active.id}:${active.updatedAt.toMillis()}`,
        kind: 'maintenance',
        message: 'Outage on Sunday.',
      },
    ])
  })

  test('bornes : début inclus, fin exclue', async ({ assert }) => {
    const startsAt = now()
    const endsAt = startsAt.plus({ hours: 1 })
    await announce({ startsAt, endsAt })
    const service = new PlatformAnnouncementService()
    const reader: AnnouncementReader = { plan: 'pro', role: 'admin', locale: 'fr' }
    const countAt = async (at: DateTime) => {
      const announcements = await service.sharedProps(reader, at)
      return announcements.length
    }
    assert.equal(await countAt(startsAt.minus({ milliseconds: 1 })), 0)
    assert.equal(await countAt(startsAt), 1)
    assert.equal(await countAt(endsAt.minus({ milliseconds: 1 })), 1)
    assert.equal(await countAt(endsAt), 0)
  })

  test('ciblage : chaque plan ne reçoit que « toutes » et le sien', async ({ client, assert }) => {
    for (const audience of ['all', 'starter', 'pro', 'enterprise'] as const) {
      await announce({ audience, messageEn: audience })
    }
    for (const plan of ['starter', 'pro', 'enterprise'] satisfies PlanTier[]) {
      const announcements = await banner(client, await createAdminUser(plan))
      assert.sameMembers(
        announcements.map((row) => row.message),
        ['all', plan]
      )
    }
  })

  test('sans abonnement : Starter ; un plan offert compte comme le plan', async ({
    client,
    assert,
    cleanup,
  }) => {
    const stripe = swapStripeBackOffice()
    cleanup(() => stripe.restore())
    const admin = await createPlatformAdmin()
    const user = await createStarterAdminUser()
    await announce({ audience: 'starter', messageEn: 'starter' })
    await announce({ audience: 'pro', messageEn: 'pro' })
    const messages = async () => {
      const announcements = await banner(client, user)
      return announcements.map((row) => row.message)
    }
    assert.deepEqual(await messages(), ['starter'])

    const offer = await client
      .post(`/admin/organizations/${user.organizationId}/subscription`)
      .json({ planTier: 'pro', duration: '3' })
      .loginAs(admin)
      .redirects(0)
    offer.assertStatus(302)
    await user.refresh()
    assert.deepEqual(await messages(), ['pro'])
  })

  test('un compte sans organisation ne voit que les annonces à tous', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await admin.merge({ organizationId: null }).save()
    await announce({ messageEn: 'all' })
    await announce({ audience: 'starter', messageEn: 'starter' })
    const response = await client.get('/admin').loginAs(admin).withInertia()
    response.assertStatus(200)
    const announcements = response.inertiaProps.platformAnnouncements as AnnouncementsSharedProps
    assert.deepEqual(
      announcements.map((row) => row.message),
      ['all']
    )
  })

  test('en impersonation, l’admin reçoit les annonces du compte consulté', async ({
    client,
    assert,
  }) => {
    const admin = await createSupportAdmin()
    const target = await createTarget(() => createAdminUser('enterprise'))
    await announce({ audience: 'enterprise' })
    const response = await client
      .get('/settings/me')
      .loginAs(admin)
      .withSession(stateFor(admin, target))
      .withInertia()
    response.assertStatus(200)
    assert.isDefined(response.inertiaProps.impersonation)
    assert.lengthOf(response.inertiaProps.platformAnnouncements as AnnouncementsSharedProps, 1)
  })

  test('un propriétaire de bateau ne voit que les maintenances, un mécanicien voit tout', async ({
    client,
    assert,
  }) => {
    const { organizationId } = await createAdminUser('pro')
    const owner = await createBoatOwnerUser(organizationId!)
    const mechanic = await createMechanicUser(organizationId!)
    await announce({ kind: 'maintenance' })
    await announce({ kind: 'feature' })
    const kinds = async (user: User) => {
      const announcements = await banner(client, user)
      return announcements.map((row) => row.kind)
    }
    assert.deepEqual(await kinds(owner), ['maintenance'])
    assert.deepEqual(await kinds(mechanic), ['maintenance', 'feature'])
  })

  test('dans la langue de l’utilisateur', async ({ client, assert }) => {
    const user = await createAdminUser('pro')
    await user.merge({ locale: 'fr' }).save()
    await announce()
    const [announcement] = await banner(client, user)
    assert.equal(announcement.message, 'Coupure dimanche.')
  })

  test('les maintenances d’abord, puis la plus récente, cinq au plus', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser('pro')
    for (const hours of [2, 3, 4, 5, 6]) {
      await announce({
        kind: 'feature',
        messageEn: `feature -${hours}`,
        startsAt: now().minus({ hours }),
      })
    }
    await announce({ messageEn: 'maintenance', startsAt: now().minus({ days: 9 }) })
    const announcements = await banner(client, user)
    assert.deepEqual(
      announcements.map((row) => row.message),
      ['maintenance', 'feature -2', 'feature -3', 'feature -4', 'feature -5']
    )
  })

  test('modifier l’annonce change sa clé : elle revient chez qui l’avait fermée', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser('pro')
    const row = await announce()
    const [before] = await banner(client, user)
    await row.merge({ messageEn: 'Outage on Monday.' }).save()
    const [after] = await banner(client, user)
    assert.notEqual(after.key, before.key)
    assert.equal(after.message, 'Outage on Monday.')
  })

  test('absente d’une visite partielle, vide pour un visiteur anonyme', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser('pro')
    await announce()
    const partial = await client
      .get('/settings/me')
      .loginAs(user)
      .withInertiaPartialReload('settings/me', ['notifications'])
    assert.notProperty(partial.inertiaProps, 'platformAnnouncements')

    const anonymous = await client.get('/login').withInertia()
    assert.deepEqual(anonymous.inertiaProps.platformAnnouncements, [])
  })
})
