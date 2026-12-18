import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import i18nManager from '@adonisjs/i18n/services/main'
import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import EmailVerificationToken from '#models/email_verification_token'
import PasswordResetToken from '#models/password_reset_token'
import User from '#models/user'
import UserSession from '#models/user_session'
import EmailQueueService from '#services/email_queue_service'
import { UserFactory } from '#database/factories/user_factory'
import { DEMO_EMAIL } from '#shared/constants/demo'
import type {
  AdminActionsPaginated,
  AdminUserDetail,
  AdminUsersPaginated,
  PlatformAdminActionType,
} from '#shared/types/admin'
import { API_TOKEN_TYPE } from '#shared/constants/public_api'
import { createAdminUser, createMemberUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Actions de support du back-office sur un compte (#1135) : couper les
 * accès, renvoyer la vérification, envoyer un lien de réinitialisation,
 * suspendre / réactiver. Chacune est consignée au journal des actions admin
 * avec la cible `user` ; chaque garde-fou refusé ne laisse aucune trace.
 */

const flash = (key: string) => i18nManager.locale('en').t(`flash.admin.userSupport.${key}`)

interface SentEmail {
  kind: 'verification' | 'passwordReset'
  to: string
  url: string
}

let sentEmails: SentEmail[] = []

function swapEmails() {
  sentEmails = []
  app.container.swap(
    EmailQueueService,
    () =>
      ({
        sendEmailVerification: async (params: { to: string; verificationUrl: string }) => {
          sentEmails.push({ kind: 'verification', to: params.to, url: params.verificationUrl })
        },
        sendPasswordReset: async (params: { to: string; resetUrl: string }) => {
          sentEmails.push({ kind: 'passwordReset', to: params.to, url: params.resetUrl })
        },
      }) as unknown as EmailQueueService
  )
}

/** Base vidée et file d'e-mails remplacée, l'une et l'autre rendues au teardown. */
async function setup() {
  const truncate = await truncateDb()
  swapEmails()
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

async function createTarget(overrides: Partial<{ emailVerifiedAt: DateTime | null }> = {}) {
  const user = await UserFactory.merge({ email: 'cible@example.com', ...overrides }).create()
  return user
}

async function openSession(user: User) {
  return UserSession.create({
    id: randomUUID(),
    userId: user.id,
    rememberMeTokenId: null,
    ipAddress: '198.51.100.1',
    userAgent: 'Mozilla/5.0',
    lastSeenAt: DateTime.now(),
    revokedAt: null,
  })
}

/** Jeton de l'API publique de l'organisation, créé par `userId`. Rend son id. */
async function insertApiToken(organizationId: number, userId: number): Promise<number> {
  const [row] = await db
    .table('auth_access_tokens')
    .insert({
      tokenable_id: organizationId,
      type: API_TOKEN_TYPE,
      name: 'Intégration',
      hash: randomUUID(),
      abilities: '["read"]',
      created_by_user_id: userId,
      created_at: new Date(),
      updated_at: new Date(),
    })
    .returning('id')
  return Number(typeof row === 'object' ? row.id : row)
}

interface JournalRow {
  action: PlatformAdminActionType
  target_type: string
  target_id: string
  admin_user_id: number
  organization_id: number | null
  metadata: { before: unknown; after: unknown }
}

async function journal(): Promise<JournalRow[]> {
  return db
    .from('platform_admin_actions')
    .select('action', 'target_type', 'target_id', 'admin_user_id', 'organization_id', 'metadata')
    .orderBy('id', 'asc')
}

const ROUTES: Array<{ method: 'post' | 'delete'; path: (id: number) => string }> = [
  { method: 'post', path: (id) => `/admin/users/${id}/revoke-access` },
  { method: 'post', path: (id) => `/admin/users/${id}/verification-email` },
  { method: 'post', path: (id) => `/admin/users/${id}/password-reset` },
  { method: 'post', path: (id) => `/admin/users/${id}/suspension` },
  { method: 'delete', path: (id) => `/admin/users/${id}/suspension` },
]

test.group('Admin — actions de support : accès (#1135)', (group) => {
  group.each.setup(setup)

  for (const route of ROUTES) {
    test(`${route.method.toUpperCase()} ${route.path(1)} : 404 pour un anonyme et un admin d’organisation`, async ({
      client,
      assert,
    }) => {
      const target = await createTarget({ emailVerifiedAt: null })
      const orgAdmin = await createAdminUser('enterprise')

      const anonymous = await client[route.method](route.path(target.id)).redirects(0)
      anonymous.assertStatus(404)
      const member = await client[route.method](route.path(target.id))
        .loginAs(orgAdmin)
        .redirects(0)
      member.assertStatus(404)

      assert.lengthOf(await journal(), 0)
      assert.lengthOf(sentEmails, 0)
      await target.refresh()
      assert.isNull(target.suspendedAt)
    })
  }
})

test.group('Admin — actions de support : écritures (#1135)', (group) => {
  group.each.setup(setup)

  test('couper tous les accès : remember-me, sessions et sessions_valid_after', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await User.rememberMeTokens.create(target, '30d')
    const session = await openSession(target)

    const response = await client
      .post(`/admin/users/${target.id}/revoke-access`)
      .header('Accept-Language', 'en')
      .header('referer', `/admin/users/${target.id}`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/admin/users/${target.id}`)
    assert.equal(response.flashMessages().success, flash('accessRevoked'))
    assert.lengthOf(await User.rememberMeTokens.all(target), 0)
    await target.refresh()
    assert.isNotNull(target.sessionsValidAfter)
    await session.refresh()
    assert.isNotNull(session.revokedAt)

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userAccessRevoked')
    assert.equal(rows[0].target_type, 'user')
    assert.equal(rows[0].target_id, String(target.id))
    assert.equal(rows[0].admin_user_id, admin.id)
    assert.isNull(rows[0].organization_id)
  })

  test('renvoyer la vérification : un lien part à une adresse non vérifiée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget({ emailVerifiedAt: null })

    const response = await client
      .post(`/admin/users/${target.id}/verification-email`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().success, flash('verificationEmailSent'))
    assert.lengthOf(sentEmails, 1)
    assert.equal(sentEmails[0].kind, 'verification')
    assert.equal(sentEmails[0].to, target.email)
    assert.match(sentEmails[0].url, /\/verify-email\/confirm\?token=[0-9a-f]+$/)
    assert.lengthOf(await EmailVerificationToken.query().where('email', target.email), 1)

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userVerificationEmailSent')
    assert.deepEqual(rows[0].metadata, { before: null, after: target.email })
  })

  test('renvoyer la vérification : refusé pour une adresse déjà vérifiée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget({ emailVerifiedAt: DateTime.now() })

    const response = await client
      .post(`/admin/users/${target.id}/verification-email`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().error, flash('emailAlreadyVerified'))
    assert.lengthOf(sentEmails, 0)
    assert.lengthOf(await journal(), 0)
  })

  test('lien de réinitialisation : envoyé à l’utilisateur, jamais montré à l’admin', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const response = await client
      .post(`/admin/users/${target.id}/password-reset`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().success, flash('passwordResetSent'))
    assert.lengthOf(sentEmails, 1)
    assert.equal(sentEmails[0].kind, 'passwordReset')
    assert.equal(sentEmails[0].to, target.email)
    assert.lengthOf(await PasswordResetToken.query().where('email', target.email), 1)

    // Le jeton ne sort ni par la réponse, ni par la session, ni par le journal.
    const token = new URL(sentEmails[0].url).searchParams.get('token')!
    assert.notInclude(JSON.stringify(response.session()), token)
    assert.notInclude(response.text(), token)
    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userPasswordResetSent')
    assert.notInclude(JSON.stringify(rows[0]), token)
  })

  test('lien de réinitialisation d’un membre d’organisation : rien dans audit_logs', async ({
    client,
    assert,
  }) => {
    // Geste du back-office : tracé par le journal admin, pas par `audit_logs`,
    // que l'organisation lit. La demande faite par l'utilisateur, elle, y
    // reste (`forgot_password.spec.ts`).
    const admin = await createPlatformAdmin()
    const member = await createAdminUser()

    const response = await client
      .post(`/admin/users/${member.id}/password-reset`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().success, flash('passwordResetSent'))
    assert.lengthOf(sentEmails, 1)
    assert.isNull(
      await AuditLog.query()
        .where('userId', member.id)
        .where('action', 'auth.reset_requested')
        .first()
    )
    const rows = await journal()
    assert.deepEqual(
      rows.map((row) => row.action),
      ['userPasswordResetSent']
    )
  }).timeout(10_000)

  for (const action of ['revoke-access', 'suspension'] as const) {
    test(`${action} : révoque les jetons API créés par le compte, pas les autres`, async ({
      client,
      assert,
    }) => {
      const admin = await createPlatformAdmin()
      const target = await createAdminUser()
      const colleague = await createMemberUser(target.organizationId!)
      await insertApiToken(target.organizationId!, target.id)
      const kept = await insertApiToken(target.organizationId!, colleague.id)

      await client.post(`/admin/users/${target.id}/${action}`).loginAs(admin).redirects(0)

      const remaining = await db.from('auth_access_tokens').select('id')
      assert.deepEqual(
        remaining.map((row: { id: number }) => row.id),
        [kept]
      )
      // Le geste reste hors de `audit_logs`, que l'organisation lit.
      assert.isNull(await AuditLog.query().where('action', 'api_token.revoke').first())
    })
  }

  test('suspendre coupe tous les accès, puis réactiver', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await User.rememberMeTokens.create(target, '30d')
    const session = await openSession(target)

    const suspended = await client
      .post(`/admin/users/${target.id}/suspension`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(suspended.flashMessages().success, flash('suspended'))
    await target.refresh()
    assert.isNotNull(target.suspendedAt)
    assert.isNotNull(target.sessionsValidAfter)
    assert.lengthOf(await User.rememberMeTokens.all(target), 0)
    await session.refresh()
    assert.isNotNull(session.revokedAt)

    const show = await client.get(`/admin/users/${target.id}`).loginAs(admin).withInertia()
    assert.isNotNull((show.inertiaProps.user as AdminUserDetail).suspendedAt)

    const reactivated = await client
      .delete(`/admin/users/${target.id}/suspension`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(reactivated.flashMessages().success, flash('unsuspended'))
    const suspendedAt = target.suspendedAt!.toISO()
    await target.refresh()
    assert.isNull(target.suspendedAt)

    const rows = await journal()
    assert.deepEqual(
      rows.map((row) => row.action),
      ['userSuspended', 'userUnsuspended']
    )
    assert.isNull(rows[0].metadata.before)
    assert.isString(rows[0].metadata.after)
    assert.equal(
      DateTime.fromISO(rows[1].metadata.before as string).toMillis(),
      DateTime.fromISO(suspendedAt!).toMillis()
    )
    assert.isNull(rows[1].metadata.after)
  })

  test('filtre « suspendus » et badge de la liste', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await UserFactory.merge({ email: 'actif@example.com' }).create()
    await client.post(`/admin/users/${target.id}/suspension`).loginAs(admin).redirects(0)

    const only = await client
      .get('/admin/users')
      .qs({ suspended: 'yes' })
      .loginAs(admin)
      .withInertia()
    const { data } = only.inertiaProps.users as AdminUsersPaginated
    assert.deepEqual(
      data.map((row) => row.email),
      [target.email]
    )
    assert.isNotNull(data[0].suspendedAt)

    const others = await client
      .get('/admin/users')
      .qs({ suspended: 'no' })
      .loginAs(admin)
      .withInertia()
    const emails = (others.inertiaProps.users as AdminUsersPaginated).data.map((row) => row.email)
    assert.notInclude(emails, target.email)
    assert.include(emails, 'actif@example.com')
  })

  test('le journal affiche l’e-mail de la cible et filtre par action', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await client.post(`/admin/users/${target.id}/revoke-access`).loginAs(admin).redirects(0)

    const response = await client
      .get('/admin/actions')
      .qs({ action: 'userAccessRevoked' })
      .loginAs(admin)
      .withInertia()
    const { data } = response.inertiaProps.actions as AdminActionsPaginated
    assert.lengthOf(data, 1)
    assert.equal(data[0].targetType, 'user')
    assert.equal(data[0].targetLabel, target.email)
    assert.notProperty(data[0], 'targetUserEmail')
  })
})

test.group('Admin — actions de support : garde-fous (#1135)', (group) => {
  group.each.setup(setup)

  for (const route of ROUTES) {
    test(`compte anonymisé : ${route.method.toUpperCase()} ${route.path(0)} refusé`, async ({
      client,
      assert,
    }) => {
      const admin = await createPlatformAdmin()
      const target = await createTarget({ emailVerifiedAt: null })
      target.anonymizedAt = DateTime.now()
      target.suspendedAt = route.method === 'delete' ? DateTime.now() : null
      await target.save()

      const response = await client[route.method](route.path(target.id))
        .header('Accept-Language', 'en')
        .loginAs(admin)
        .redirects(0)

      assert.equal(response.flashMessages().error, flash('anonymized'))
      assert.lengthOf(await journal(), 0)
      assert.lengthOf(sentEmails, 0)
    })

    test(`compte démo : ${route.method.toUpperCase()} ${route.path(0)} introuvable`, async ({
      client,
      assert,
    }) => {
      const admin = await createPlatformAdmin()
      const demo = await UserFactory.merge({ email: DEMO_EMAIL, emailVerifiedAt: null }).create()

      const response = await client[route.method](route.path(demo.id)).loginAs(admin).redirects(0)

      response.assertHeader('location', '/admin/users')
      assert.lengthOf(await journal(), 0)
      assert.lengthOf(sentEmails, 0)
      await demo.refresh()
      assert.isNull(demo.suspendedAt)
    })
  }

  test('on ne se suspend pas soi-même', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await client
      .post(`/admin/users/${admin.id}/suspension`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().error, flash('cannotSuspendSelf'))
    await admin.refresh()
    assert.isNull(admin.suspendedAt)
    assert.lengthOf(await journal(), 0)
  })

  test('on ne suspend pas un autre admin plateforme', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const other = await createTarget()
    other.isPlatformAdmin = true
    await other.save()

    const response = await client
      .post(`/admin/users/${other.id}/suspension`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)

    assert.equal(response.flashMessages().error, flash('cannotSuspendPlatformAdmin'))
    await other.refresh()
    assert.isNull(other.suspendedAt)
    assert.lengthOf(await journal(), 0)
  })

  test('suspendre deux fois, ou réactiver un compte actif, est refusé', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()

    const notSuspended = await client
      .delete(`/admin/users/${target.id}/suspension`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)
    assert.equal(notSuspended.flashMessages().error, flash('notSuspended'))

    await client.post(`/admin/users/${target.id}/suspension`).loginAs(admin).redirects(0)
    const again = await client
      .post(`/admin/users/${target.id}/suspension`)
      .header('Accept-Language', 'en')
      .loginAs(admin)
      .redirects(0)
    assert.equal(again.flashMessages().error, flash('alreadySuspended'))

    const rows = await journal()
    assert.deepEqual(
      rows.map((row) => row.action),
      ['userSuspended']
    )
  })

  test('un id au-delà d’un integer PostgreSQL : introuvable, pas de 500', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()

    const show = await client.get('/admin/users/99999999999').loginAs(admin).redirects(0)
    show.assertHeader('location', '/admin/users')
    const write = await client
      .post('/admin/users/99999999999/suspension')
      .loginAs(admin)
      .redirects(0)
    write.assertHeader('location', '/admin/users')
    assert.lengthOf(await journal(), 0)
  })

  test('le journal garde l’id d’une cible supprimée depuis', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await createTarget()
    await client.post(`/admin/users/${target.id}/revoke-access`).loginAs(admin).redirects(0)
    await target.delete()

    const response = await client.get('/admin/actions').loginAs(admin).withInertia()
    const { data } = response.inertiaProps.actions as AdminActionsPaginated
    assert.equal(data[0].targetLabel, String(target.id))
  })

  test('un compte inconnu ne laisse aucune trace', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await client.post('/admin/users/999999/suspension').loginAs(admin).redirects(0)

    response.assertHeader('location', '/admin/users')
    assert.lengthOf(await journal(), 0)
  })

  test('suspended_at n’est jamais sérialisé ni modifiable par le profil', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()

    await client
      .put('/settings/profile')
      .loginAs(user)
      .form({ fullName: 'Nouveau Nom', suspendedAt: DateTime.now().toISO() })
      .redirects(0)
    await user.refresh()
    assert.equal(user.fullName, 'Nouveau Nom')
    assert.isNull(user.suspendedAt)

    user.suspendedAt = DateTime.now()
    assert.notProperty(user.serialize(), 'suspendedAt')
    assert.notProperty(user.toJSON(), 'suspendedAt')
  })
})
