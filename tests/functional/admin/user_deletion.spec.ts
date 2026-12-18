import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import i18nManager from '@adonisjs/i18n/services/main'
import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import UserSession from '#models/user_session'
import AccountService from '#services/account_service'
import EmailQueueService from '#services/email_queue_service'
import { UserFactory } from '#database/factories/user_factory'
import { ACCOUNT_DELETION_GRACE_DAYS } from '#shared/constants/account_deletion'
import { DEMO_EMAIL } from '#shared/constants/demo'
import type {
  AdminUserDetail,
  AdminUsersPaginated,
  PlatformAdminActionType,
} from '#shared/types/admin'
import { createAdminUser, createMemberUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Suppression d'un compte depuis le back-office (#1139) : demande confirmée
 * par la ressaisie de l'e-mail, même parcours que le libre-service (accès
 * coupés, e-mail, rétractation, anonymisation par la purge), annulation.
 * Chaque écriture est consignée au journal admin ; chaque refus n'y laisse
 * aucune trace.
 */

const flash = (key: string, params?: Record<string, string>) =>
  i18nManager.locale('en').t(`flash.admin.userDeletion.${key}`, params)

let sentEmails: Array<{ kind: string; to: string; purgeAt: DateTime }> = []

async function setup() {
  const truncate = await truncateDb()
  sentEmails = []
  app.container.swap(
    EmailQueueService,
    () =>
      ({
        sendDeletionScheduled: async (params: { kind: string; to: string; purgeAt: DateTime }) => {
          sentEmails.push({ kind: params.kind, to: params.to, purgeAt: params.purgeAt })
        },
      }) as unknown as EmailQueueService
  )
  return async () => {
    app.container.restore(EmailQueueService)
    await truncate()
  }
}

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.merge({ fullName: 'Zoé Admin' }).create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

/** Membre (non admin) d'une organisation : rien ne bloque sa suppression. */
async function createTarget(): Promise<User> {
  const owner = await createAdminUser()
  return createMemberUser(owner.organizationId!)
}

interface JournalRow {
  action: PlatformAdminActionType
  target_type: string
  target_id: string
  admin_user_id: number
  metadata: { before: unknown; after: unknown }
}

async function journal(): Promise<JournalRow[]> {
  return db
    .from('platform_admin_actions')
    .select('action', 'target_type', 'target_id', 'admin_user_id', 'metadata')
    .orderBy('id', 'asc')
}

function requestDeletion(
  client: ApiClient,
  admin: User,
  target: User,
  confirmEmail: string = target.email
) {
  return client
    .post(`/admin/users/${target.id}/deletion`)
    .header('Accept-Language', 'en')
    .header('referer', `/admin/users/${target.id}`)
    .form({ confirmEmail })
    .loginAs(admin)
    .redirects(0)
}

test.group('Admin — suppression d’un compte : accès (#1139)', (group) => {
  group.each.setup(setup)

  for (const method of ['post', 'delete'] as const) {
    test(`${method.toUpperCase()} /admin/users/:id/deletion : 404 pour un anonyme et un admin d’organisation`, async ({
      client,
      assert,
    }) => {
      const target = await createTarget()
      const orgAdmin = await createAdminUser('enterprise')

      const anonymous = await client[method](`/admin/users/${target.id}/deletion`)
        .form({ confirmEmail: target.email })
        .redirects(0)
      anonymous.assertStatus(404)
      const member = await client[method](`/admin/users/${target.id}/deletion`)
        .form({ confirmEmail: target.email })
        .loginAs(orgAdmin)
        .redirects(0)
      member.assertStatus(404)

      assert.lengthOf(await journal(), 0)
      await target.refresh()
      assert.isNull(target.deletionRequestedAt)
    })
  }
})

test.group('Admin — suppression d’un compte : demande (#1139)', (group) => {
  group.each.setup(setup)

  test('demande : accès coupés, e-mail du libre-service, journal, date d’effet', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await User.rememberMeTokens.create(target, '30d')
    const session = await UserSession.create({
      id: randomUUID(),
      userId: target.id,
      rememberMeTokenId: null,
      ipAddress: '198.51.100.1',
      userAgent: 'Mozilla/5.0',
      lastSeenAt: DateTime.now(),
      revokedAt: null,
    })
    await db.table('push_subscriptions').insert({
      user_id: target.id,
      organization_id: target.organizationId!,
      endpoint: 'https://push.example.test/abc',
      endpoint_hash: 'a'.repeat(64),
      p256dh: 'key',
      auth: 'auth',
      created_at: new Date(),
      updated_at: new Date(),
    })

    // Casse et espaces ignorés : l'admin recopie l'adresse affichée.
    const response = await requestDeletion(
      client,
      admin,
      target,
      `  ${target.email.toUpperCase()} `
    )

    response.assertStatus(302)
    response.assertHeader('location', `/admin/users/${target.id}`)
    assert.match(String(response.flashMessages().success), /anonymized on /)

    await target.refresh()
    assert.isNotNull(target.deletionRequestedAt)
    assert.isNull(target.anonymizedAt)
    assert.isNotNull(target.sessionsValidAfter)
    assert.lengthOf(await User.rememberMeTokens.all(target), 0)
    await session.refresh()
    assert.isNotNull(session.revokedAt)
    assert.lengthOf(await db.from('push_subscriptions').where('user_id', target.id), 0)

    const purgeAt = target.deletionRequestedAt!.plus({ days: ACCOUNT_DELETION_GRACE_DAYS })
    assert.lengthOf(sentEmails, 1)
    assert.equal(sentEmails[0].kind, 'account')
    assert.equal(sentEmails[0].to, target.email)
    assert.equal(sentEmails[0].purgeAt.toISO(), purgeAt.toISO())

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userDeletionRequested')
    assert.equal(rows[0].target_type, 'user')
    assert.equal(rows[0].target_id, String(target.id))
    assert.equal(rows[0].admin_user_id, admin.id)
    assert.isNull(rows[0].metadata.before)
    assert.equal(DateTime.fromISO(String(rows[0].metadata.after)).toMillis(), purgeAt.toMillis())

    // Geste du back-office : pas de ligne dans `audit_logs`, que l'organisation lit.
    assert.isNull(
      await AuditLog.query()
        .where('userId', target.id)
        .where('action', 'account.delete_requested')
        .first()
    )
  })

  test('fiche et liste : date d’effet affichée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await requestDeletion(client, admin, target)
    await target.refresh()
    const expected = target.deletionRequestedAt!.plus({ days: ACCOUNT_DELETION_GRACE_DAYS })

    const show = await client.get(`/admin/users/${target.id}`).loginAs(admin).withInertia()
    const detail = show.inertiaProps.user as AdminUserDetail
    assert.equal(DateTime.fromISO(detail.deletionScheduledFor!).toMillis(), expected.toMillis())
    assert.deepEqual(detail.deletionBlockedBy, [])

    const list = await client
      .get('/admin/users')
      .qs({ q: target.email })
      .loginAs(admin)
      .withInertia()
    const { data } = list.inertiaProps.users as AdminUsersPaginated
    const row = data.find((user) => user.id === target.id)!
    assert.equal(DateTime.fromISO(row.deletionScheduledFor!).toMillis(), expected.toMillis())
  })

  test('e-mail ressaisi différent : refusé, rien n’est fait', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await requestDeletion(client, admin, target, 'autre@example.com')

    assert.equal(response.flashMessages().error, flash('confirmationMismatch'))
    await target.refresh()
    assert.isNull(target.deletionRequestedAt)
    assert.lengthOf(sentEmails, 0)
    assert.lengthOf(await journal(), 0)
  })

  test('confirmation absente : erreur de validation, rien n’est fait', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .post(`/admin/users/${target.id}/deletion`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    await target.refresh()
    assert.isNull(target.deletionRequestedAt)
    assert.lengthOf(await journal(), 0)
  })

  test('seul admin d’une organisation active : refusé, organisations nommées', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const owner = await createAdminUser()
    const organization = await Organization.findOrFail(owner.organizationId!)

    const refused = await requestDeletion(client, admin, owner)
    assert.equal(
      refused.flashMessages().error,
      flash('lastAdmin', { organizations: organization.name })
    )
    await owner.refresh()
    assert.isNull(owner.deletionRequestedAt)
    assert.lengthOf(await journal(), 0)

    const show = await client.get(`/admin/users/${owner.id}`).loginAs(admin).withInertia()
    assert.deepEqual((show.inertiaProps.user as AdminUserDetail).deletionBlockedBy, [
      organization.name,
    ])

    // Un second admin transféré : la demande passe.
    const colleague = await createMemberUser(organization.id)
    await OrganizationMembership.query()
      .where('userId', colleague.id)
      .where('organizationId', organization.id)
      .update({ role: 'admin' })
    OrganizationMembership.invalidateRoles()

    const accepted = await requestDeletion(client, admin, owner)
    assert.match(String(accepted.flashMessages().success), /anonymized on /)
    await owner.refresh()
    assert.isNotNull(owner.deletionRequestedAt)
  })

  test('soi-même et autre admin plateforme : refusés', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const other = await createPlatformAdmin()

    const self = await requestDeletion(client, admin, admin)
    assert.equal(self.flashMessages().error, flash('cannotDeleteSelf'))
    const peer = await requestDeletion(client, admin, other)
    assert.equal(peer.flashMessages().error, flash('cannotDeletePlatformAdmin'))

    await admin.refresh()
    await other.refresh()
    assert.isNull(admin.deletionRequestedAt)
    assert.isNull(other.deletionRequestedAt)
    assert.lengthOf(sentEmails, 0)
    assert.lengthOf(await journal(), 0)
  })

  test('compte démo : introuvable ; compte anonymisé : refusé', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const demo = await UserFactory.merge({ email: DEMO_EMAIL }).create()
    const anonymized = await UserFactory.merge({ anonymizedAt: DateTime.now() }).create()

    const demoResponse = await requestDeletion(client, admin, demo)
    demoResponse.assertHeader('location', '/admin/users')
    assert.equal(
      demoResponse.flashMessages().error,
      i18nManager.locale('en').t('flash.admin.userNotFound')
    )

    const anonymizedResponse = await requestDeletion(client, admin, anonymized)
    assert.equal(
      anonymizedResponse.flashMessages().error,
      i18nManager.locale('en').t('flash.admin.userSupport.anonymized')
    )

    await demo.refresh()
    assert.isNull(demo.deletionRequestedAt)
    assert.lengthOf(await journal(), 0)
  })

  test('demande déjà posée : refusée, une seule entrée au journal', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    await requestDeletion(client, admin, target)
    const again = await requestDeletion(client, admin, target)

    assert.equal(again.flashMessages().error, flash('alreadyRequested'))
    assert.lengthOf(sentEmails, 1)
    assert.lengthOf(await journal(), 1)
  })

  test('au terme du délai, la purge du libre-service anonymise le compte', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await requestDeletion(client, admin, target)

    const service = await app.container.make(AccountService)
    assert.equal(await service.purgeExpired(), 0)
    const later = DateTime.now().plus({ days: ACCOUNT_DELETION_GRACE_DAYS, minutes: 1 })
    assert.equal(await service.purgeExpired(later), 1)

    await target.refresh()
    assert.isNotNull(target.anonymizedAt)
    assert.match(target.email, /^deleted-user-\d+@deleted\.invalid$/)
    assert.lengthOf(await OrganizationMembership.query().where('userId', target.id), 0)
  }).timeout(10_000)
})

test.group('Admin — suppression d’un compte : annulation (#1139)', (group) => {
  group.each.setup(setup)

  test('annule une demande en cours et la consigne', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    // Demande faite en libre-service : le back-office l'annule aussi.
    const requestedAt = DateTime.now().minus({ days: 3 })
    target.deletionRequestedAt = requestedAt
    await target.save()

    const response = await client
      .delete(`/admin/users/${target.id}/deletion`)
      .header('Accept-Language', 'en')
      .header('referer', `/admin/users/${target.id}`)
      .loginAs(admin)
      .redirects(0)

    response.assertHeader('location', `/admin/users/${target.id}`)
    assert.equal(response.flashMessages().success, flash('cancelled'))
    await target.refresh()
    assert.isNull(target.deletionRequestedAt)

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userDeletionCancelled')
    assert.equal(rows[0].target_id, String(target.id))
    assert.equal(
      DateTime.fromISO(String(rows[0].metadata.before)).toMillis(),
      requestedAt.plus({ days: ACCOUNT_DELETION_GRACE_DAYS }).toMillis()
    )
    assert.isNull(rows[0].metadata.after)

    // Plus rien à purger.
    const service = await app.container.make(AccountService)
    assert.equal(await service.purgeExpired(DateTime.now().plus({ days: 60 })), 0)
  })

  test('sans demande en cours : refusée, rien au journal', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .delete(`/admin/users/${target.id}/deletion`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().error, flash('notRequested'))
    assert.lengthOf(await journal(), 0)
  })
})
