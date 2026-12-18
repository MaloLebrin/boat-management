import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import EmailVerificationToken from '#models/email_verification_token'
import PasswordResetToken from '#models/password_reset_token'
import User from '#models/user'
import UserSession from '#models/user_session'
import EmailQueueService from '#services/email_queue_service'
import { UserFactory } from '#database/factories/user_factory'
import { DEMO_EMAIL } from '#shared/constants/demo'
import type { AdminUserDetail } from '#shared/types/admin'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Actions de support du back-office sur un compte (#1135) : couper les accès,
 * renvoyer un e-mail, suspendre. Chacune est consignée au journal des actions
 * admin ; un compte suspendu ne se connecte plus.
 */

interface SentEmail {
  kind: 'verification' | 'reset'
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
          sentEmails.push({ kind: 'reset', to: params.to, url: params.resetUrl })
        },
        sendNewLogin: async () => {},
      }) as unknown as EmailQueueService
  )
}

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.merge({ fullName: 'Zoé Admin' }).create()
  user.isPlatformAdmin = true
  await user.save()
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

async function journal() {
  return db
    .from('platform_admin_actions')
    .orderBy('id', 'asc')
    .select('action', 'target_type', 'target_id', 'admin_user_id', 'organization_id', 'metadata')
}

async function columnOf<K extends 'suspendedAt' | 'sessionsValidAfter' | 'lastLoginAt'>(
  user: User,
  key: K
): Promise<User[K]> {
  const fresh = await User.findOrFail(user.id)
  return fresh[key]
}

async function reload(user: User): Promise<User> {
  return User.findOrFail(user.id)
}

const ROUTES: Array<{ method: 'post' | 'delete'; path: string }> = [
  { method: 'post', path: 'revoke-access' },
  { method: 'post', path: 'verification-email' },
  { method: 'post', path: 'password-reset' },
  { method: 'post', path: 'suspension' },
  { method: 'delete', path: 'suspension' },
]

test.group('Admin — actions de support : accès (#1135)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    swapEmails()
    return () => app.container.restore(EmailQueueService)
  })

  for (const { method, path } of ROUTES) {
    test(`${method.toUpperCase()} /admin/users/:id/${path} : 404 hors admin plateforme`, async ({
      client,
      assert,
    }) => {
      const target = await UserFactory.create()
      const orgAdmin = await createAdminUser('enterprise')

      const anonymous = await client[method](`/admin/users/${target.id}/${path}`).redirects(0)
      anonymous.assertStatus(404)
      const forbidden = await client[method](`/admin/users/${target.id}/${path}`)
        .loginAs(orgAdmin)
        .redirects(0)
      forbidden.assertStatus(404)

      assert.lengthOf(await journal(), 0)
      assert.isNull(await columnOf(target, 'suspendedAt'))
    })
  }

  test('le compte démo reste introuvable', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const demo = await UserFactory.merge({ email: DEMO_EMAIL }).create()

    const response = await client
      .post(`/admin/users/${demo.id}/suspension`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/admin/users')
    response.assertFlashMessage('error', 'User not found.')
    assert.isNull(await columnOf(demo, 'suspendedAt'))
  })

  test('un compte anonymisé refuse toute action', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.merge({ anonymizedAt: DateTime.now() }).create()

    const response = await client
      .post(`/admin/users/${target.id}/password-reset`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('error', 'This account is anonymized: no action is possible.')
    assert.lengthOf(sentEmails, 0)
    assert.lengthOf(await journal(), 0)
  })
})

test.group('Admin — actions de support : accès et e-mails (#1135)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    swapEmails()
    return () => app.container.restore(EmailQueueService)
  })

  test('couper les accès ferme les sessions et le consigne', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.create()
    await openSession(target)
    await openSession(target)

    const response = await client
      .post(`/admin/users/${target.id}/revoke-access`)
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('success', 'All access for this account has been revoked.')
    assert.isNotNull(await columnOf(target, 'sessionsValidAfter'))
    const open = await UserSession.query().where('userId', target.id).whereNull('revokedAt')
    assert.lengthOf(open, 0)

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.deepInclude(rows[0], {
      action: 'userAccessRevoked',
      target_type: 'user',
      target_id: String(target.id),
      admin_user_id: admin.id,
      organization_id: null,
    })
    assert.deepEqual(rows[0].metadata, { before: 2, after: 0 })
  })

  test('on ne coupe pas ses propres accès', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()

    const response = await client
      .post(`/admin/users/${admin.id}/revoke-access`)
      .loginAs(admin)
      .redirects(0)

    response.assertFlashMessage('error', 'This action cannot target your own account.')
    assert.isNull(await columnOf(admin, 'sessionsValidAfter'))
    assert.lengthOf(await journal(), 0)
  })

  test('renvoie l’e-mail de vérification d’une adresse non vérifiée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.merge({ emailVerifiedAt: null }).create()

    const response = await client
      .post(`/admin/users/${target.id}/verification-email`)
      .loginAs(admin)
      .redirects(0)

    response.assertFlashMessage('success', 'Verification email sent.')
    assert.lengthOf(sentEmails, 1)
    assert.equal(sentEmails[0].kind, 'verification')
    assert.equal(sentEmails[0].to, target.email)
    assert.include(sentEmails[0].url, '/verify-email/confirm?token=')
    assert.lengthOf(await EmailVerificationToken.query().where('email', target.email), 1)
    const rows = await journal()
    assert.equal(rows[0].action, 'userVerificationEmailSent')
    assert.deepEqual(rows[0].metadata, { before: null, after: null })
  })

  test('refuse l’e-mail de vérification d’une adresse déjà vérifiée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.merge({ emailVerifiedAt: DateTime.now() }).create()

    const response = await client
      .post(`/admin/users/${target.id}/verification-email`)
      .loginAs(admin)
      .redirects(0)

    response.assertFlashMessage('error', 'This address is already verified.')
    assert.lengthOf(sentEmails, 0)
    assert.lengthOf(await journal(), 0)
  })

  test('envoie un lien de réinitialisation au titulaire seulement', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.create()

    const response = await client
      .post(`/admin/users/${target.id}/password-reset`)
      .loginAs(admin)
      .redirects(0)

    response.assertFlashMessage('success', 'Password reset link sent.')
    assert.lengthOf(sentEmails, 1)
    assert.deepInclude(sentEmails[0], { kind: 'reset', to: target.email })
    assert.lengthOf(await PasswordResetToken.query().where('email', target.email), 1)
    // Le lien ne part que par e-mail : ni flash ni page ne le portent.
    const token = sentEmails[0].url.split('token=')[1]
    assert.notInclude(JSON.stringify(response.flashMessages()), token)
    const rows = await journal()
    assert.equal(rows[0].action, 'userPasswordResetSent')
  })

  test('un envoi en échec n’est pas consigné', async ({ client, assert }) => {
    app.container.swap(
      EmailQueueService,
      () =>
        ({
          sendPasswordReset: async () => {
            throw new Error('queue down')
          },
        }) as unknown as EmailQueueService
    )
    const admin = await createPlatformAdmin()
    const target = await UserFactory.create()

    await client.post(`/admin/users/${target.id}/password-reset`).loginAs(admin).redirects(0)

    assert.lengthOf(await journal(), 0)
  })
})

test.group('Admin — suspension (#1135)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    swapEmails()
    return () => app.container.restore(EmailQueueService)
  })

  test('suspend le compte, coupe ses accès et le consigne', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.create()
    await openSession(target)

    const response = await client
      .post(`/admin/users/${target.id}/suspension`)
      .loginAs(admin)
      .redirects(0)

    response.assertFlashMessage('success', 'Account suspended: its access has been revoked.')
    const reloaded = await reload(target)
    assert.isNotNull(reloaded.suspendedAt)
    assert.isNotNull(reloaded.sessionsValidAfter)
    assert.lengthOf(await UserSession.query().where('userId', target.id).whereNull('revokedAt'), 0)

    const rows = await journal()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].action, 'userSuspended')
    assert.deepEqual(rows[0].metadata, { before: false, after: true })
  })

  test('une deuxième suspension ne laisse pas de deuxième entrée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.create()

    await client.post(`/admin/users/${target.id}/suspension`).loginAs(admin).redirects(0)
    await client.post(`/admin/users/${target.id}/suspension`).loginAs(admin).redirects(0)

    assert.lengthOf(await journal(), 1)
  })

  test('refuse de suspendre soi-même ou un autre admin plateforme', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const otherAdmin = await createPlatformAdmin()

    const self = await client
      .post(`/admin/users/${admin.id}/suspension`)
      .loginAs(admin)
      .redirects(0)
    self.assertFlashMessage('error', 'This action cannot target your own account.')

    const other = await client
      .post(`/admin/users/${otherAdmin.id}/suspension`)
      .loginAs(admin)
      .redirects(0)
    other.assertFlashMessage(
      'error',
      "Remove this account's platform admin access first (admin:grant --revoke)."
    )

    assert.isNull(await columnOf(admin, 'suspendedAt'))
    assert.isNull(await columnOf(otherAdmin, 'suspendedAt'))
    assert.lengthOf(await journal(), 0)
  })

  test('lever la suspension rend la connexion possible', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.merge({ suspendedAt: DateTime.now() }).create()

    const response = await client
      .delete(`/admin/users/${target.id}/suspension`)
      .loginAs(admin)
      .redirects(0)

    response.assertFlashMessage('success', 'Suspension lifted: the account can sign in again.')
    assert.isNull(await columnOf(target, 'suspendedAt'))
    const rows = await journal()
    assert.equal(rows[0].action, 'userUnsuspended')
    assert.deepEqual(rows[0].metadata, { before: true, after: false })

    const login = await client
      .post('/login')
      .form({ email: target.email, password: 'Password123!' })
      .redirects(0)
    assert.notEqual(login.header('location'), '/login')
  })

  test('lever la suspension d’un compte actif ne consigne rien', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.create()

    await client.delete(`/admin/users/${target.id}/suspension`).loginAs(admin).redirects(0)

    assert.lengthOf(await journal(), 0)
  })

  test('la fiche expose la suspension et le compte de l’admin', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const target = await UserFactory.merge({ suspendedAt: DateTime.now() }).create()

    const show = await client.get(`/admin/users/${target.id}`).loginAs(admin).withInertia()
    const detail = show.inertiaProps.user as AdminUserDetail
    assert.isNotNull(detail.suspendedAt)
    assert.isFalse(detail.isSelf)

    const own = await client.get(`/admin/users/${admin.id}`).loginAs(admin).withInertia()
    assert.isTrue((own.inertiaProps.user as AdminUserDetail).isSelf)
  })

  test('la liste filtre les comptes suspendus', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const suspended = await UserFactory.merge({ suspendedAt: DateTime.now() }).create()
    const active = await UserFactory.create()

    const response = await client
      .get('/admin/users')
      .qs({ suspended: 'yes' })
      .loginAs(admin)
      .withInertia()
    const { data } = response.inertiaProps.users as { data: Array<{ id: number }> }
    assert.deepEqual(
      data.map((row) => row.id),
      [suspended.id]
    )

    const others = await client
      .get('/admin/users')
      .qs({ suspended: 'no' })
      .loginAs(admin)
      .withInertia()
    const ids = (others.inertiaProps.users as { data: Array<{ id: number }> }).data.map(
      (row) => row.id
    )
    assert.include(ids, active.id)
    assert.notInclude(ids, suspended.id)
  })
})

test.group('Compte suspendu : connexion et sessions (#1135)', (group) => {
  group.each.setup(() => truncateDb())

  test('la connexion par mot de passe est refusée', async ({ client, assert }) => {
    const user = await createAdminUser()
    user.suspendedAt = DateTime.now()
    await user.save()

    const response = await client
      .post('/login')
      .header('Accept-Language', 'en')
      .form({ email: user.email, password: 'Password123!' })
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/login')
    response.assertFlashMessage(
      'error',
      'This account is suspended. Contact FleetAi support to learn more.'
    )
    assert.isNull(await columnOf(user, 'lastLoginAt'))
  })

  test('un mauvais mot de passe ne révèle pas la suspension', async ({ client, assert }) => {
    const user = await createAdminUser()
    user.suspendedAt = DateTime.now()
    await user.save()

    const response = await client
      .post('/login')
      .header('Accept-Language', 'en')
      .form({ email: user.email, password: 'WrongPassword!' })
      .redirects(0)

    assert.equal(response.flashMessages().error, 'Incorrect email or password.')
  })

  test('une session encore ouverte est déconnectée', async ({ client }) => {
    const user = await createAdminUser()
    user.suspendedAt = DateTime.now()
    await user.save()

    const response = await client
      .get('/dashboard')
      .header('Accept-Language', 'en')
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/login')
    response.assertFlashMessage(
      'error',
      'This account is suspended. Contact FleetAi support to learn more.'
    )
  })
})
