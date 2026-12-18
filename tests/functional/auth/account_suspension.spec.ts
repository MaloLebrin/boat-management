import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import User from '#models/user'
import UserSsoIdentity from '#models/user_sso_identity'
import SsoDriverResolver from '#services/sso_driver_resolver'
import TwoFactorService from '#services/two_factor_service'
import { TWO_FACTOR_PENDING_SESSION_KEY } from '#shared/constants/two_factor'
import type { SsoCallbackDriver } from '#shared/types/sso'
import { totpCode } from '#utils/totp'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Compte suspendu par un admin plateforme (#1135) : aucune connexion, ni par
 * mot de passe, ni par second facteur, ni par SSO, et la session déjà ouverte
 * est coupée. Le message dédié n'apparaît qu'après des identifiants valides :
 * un mauvais mot de passe reçoit le refus de tout le monde.
 */

const PASSWORD = 'Password123!'
const SUSPENDED = i18nManager.locale('en').t('flash.auth.accountSuspended')
const BAD_CREDENTIALS = 'Incorrect email or password.'

let ipCounter = 0
/** IP distincte par requête : les compteurs par IP ne doivent pas interférer. */
function nextIp() {
  ipCounter += 1
  return `198.21.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
}

async function suspend(user: User): Promise<void> {
  user.suspendedAt = DateTime.now()
  await user.save()
}

async function login(client: ApiClient, email: string, password = PASSWORD) {
  return client
    .post('/login')
    .header('Accept-Language', 'en')
    .header('x-forwarded-for', nextIp())
    .form({ email, password })
    .redirects(0)
}

/** 2FA activée par le service ; le pas consommé et la révocation sont annulés. */
async function enableTwoFactor(user: User): Promise<string> {
  const service = await app.container.make(TwoFactorService)
  const setup = await service.beginSetup(user)
  await service.confirmSetup(user, totpCode(setup.secret))
  await db
    .from('users')
    .where('id', user.id)
    .update({ two_factor_last_used_step: null, sessions_valid_after: null })
  return setup.secret
}

/** L'IdP renvoie un profil vérifié pour `email`, subject fixe. */
function swapSsoDriver(email: string) {
  const driver: SsoCallbackDriver = {
    accessDenied: () => false,
    stateMisMatch: () => false,
    hasError: () => false,
    user: async () => ({
      id: 'google-subject-suspended',
      name: 'Marin Dupont',
      email,
      emailVerificationState: 'verified',
      // Compte Google Workspace du domaine : Google fait autorité sur l'adresse.
      original: { hd: 'port-exemple.fr' },
    }),
  }
  app.container.swap(SsoDriverResolver, () => {
    const resolver = new SsoDriverResolver()
    resolver.callbackDriver = () => driver
    return resolver
  })
}

async function ssoCallback(client: ApiClient) {
  return client
    .get('/auth/sso/google/callback')
    .qs({ code: 'auth-code', state: 'state-value' })
    .header('Accept-Language', 'en')
    .header('x-forwarded-for', nextIp())
    .redirects(0)
}

async function enterpriseUser(email: string): Promise<User> {
  const user = await createAdminUser('enterprise')
  user.email = email
  user.emailVerifiedAt = DateTime.now()
  await user.save()
  return user
}

test.group('Compte suspendu — connexion par mot de passe (#1135)', (group) => {
  group.each.setup(() => truncateDb())

  test('identifiants valides : message dédié, aucune session', async ({ client, assert }) => {
    const user = await createAdminUser()
    await suspend(user)

    const response = await login(client, user.email)

    response.assertHeader('location', '/login')
    assert.equal(response.flashMessages().error, SUSPENDED)
    assert.notProperty(response.session(), 'auth_web')
    await user.refresh()
    assert.isNull(user.lastLoginAt)
  })

  test('mauvais mot de passe : le refus de tout le monde, sans révéler la suspension', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    await suspend(user)

    const response = await login(client, user.email, 'WrongPassword!')

    assert.equal(response.flashMessages().error, BAD_CREDENTIALS)
    assert.notProperty(response.session(), 'auth_web')
  })

  test('« se souvenir de moi » ne pose aucun remember-me', async ({ client, assert }) => {
    const user = await createAdminUser()
    await suspend(user)

    await client
      .post('/login')
      .header('x-forwarded-for', nextIp())
      .form({ email: user.email, password: PASSWORD, remember: true })
      .redirects(0)

    assert.lengthOf(await User.rememberMeTokens.all(user), 0)
  })

  test('une fois réactivé, le compte se connecte de nouveau', async ({ client, assert }) => {
    const user = await createAdminUser()
    await suspend(user)
    user.suspendedAt = null
    await user.save()

    const response = await login(client, user.email)

    response.assertHeader('location', '/dashboard')
    assert.equal(response.session().auth_web, user.id)
  })
})

test.group('Compte suspendu — second facteur (#1135)', (group) => {
  group.each.setup(() => truncateDb())

  test('refusé dès le mot de passe : aucun défi 2FA n’est ouvert', async ({ client, assert }) => {
    const user = await createAdminUser()
    await enableTwoFactor(user)
    await user.refresh()
    await suspend(user)

    const response = await login(client, user.email)

    response.assertHeader('location', '/login')
    assert.equal(response.flashMessages().error, SUSPENDED)
    assert.notProperty(response.session(), TWO_FACTOR_PENDING_SESSION_KEY)
  })

  test('suspendu entre le mot de passe et le code : le code ne suffit pas', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const secret = await enableTwoFactor(user)
    await user.refresh()
    await suspend(user)

    const response = await client
      .post('/login/2fa')
      .header('Accept-Language', 'en')
      .header('x-forwarded-for', nextIp())
      .withSession({
        [TWO_FACTOR_PENDING_SESSION_KEY]: {
          userId: user.id,
          remember: true,
          expiresAt: DateTime.now().plus({ minutes: 5 }).toISO(),
        },
      })
      .form({ code: totpCode(secret) })
      .redirects(0)

    response.assertHeader('location', '/login')
    assert.equal(response.flashMessages().error, SUSPENDED)
    assert.notProperty(response.session(), 'auth_web')
    assert.notProperty(response.session(), TWO_FACTOR_PENDING_SESSION_KEY)
    assert.lengthOf(await User.rememberMeTokens.all(user), 0)
  })
})

test.group('Compte suspendu — SSO (#1135)', (group) => {
  group.each.setup(async () => {
    const truncate = await truncateDb()
    return async () => {
      app.container.restore(SsoDriverResolver)
      await truncate()
    }
  })

  test('identité déjà liée : refusée, aucune session, sans recopier code et state', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await UserSsoIdentity.create({
      userId: user.id,
      provider: 'google',
      subject: 'google-subject-suspended',
      email: user.email,
    })
    await suspend(user)
    swapSsoDriver(user.email)

    const response = await ssoCallback(client)

    response.assertHeader('location', '/login')
    assert.equal(response.flashMessages().error, SUSPENDED)
    assert.notProperty(response.session(), 'auth_web')
  })

  test('liaison par e-mail : refusée avant d’écrire l’identité', async ({ client, assert }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await suspend(user)
    swapSsoDriver(user.email)

    const response = await ssoCallback(client)

    response.assertHeader('location', '/login')
    assert.equal(response.flashMessages().error, SUSPENDED)
    assert.notProperty(response.session(), 'auth_web')
    assert.lengthOf(await UserSsoIdentity.query().where('userId', user.id), 0)
  })
})

test.group('Compte suspendu — session déjà ouverte (#1135)', (group) => {
  group.each.setup(() => truncateDb())

  test('la requête suivante déconnecte le compte', async ({ client, assert }) => {
    const user = await createAdminUser()
    await suspend(user)

    const response = await client
      .get('/dashboard')
      .header('Accept-Language', 'en')
      .loginAs(user)
      .redirects(0)

    response.assertHeader('location', '/login')
    assert.equal(response.flashMessages().error, SUSPENDED)
    assert.notProperty(response.session(), 'auth_web')
  })

  test('un compte actif garde sa session', async ({ client }) => {
    const user = await createAdminUser()

    const response = await client.get('/dashboard').loginAs(user).redirects(0)

    response.assertStatus(200)
  })
})
