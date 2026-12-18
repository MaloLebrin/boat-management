import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import UserSsoIdentity from '#models/user_sso_identity'
import { UserFactory } from '#database/factories/user_factory'
import AccountService from '#services/account_service'
import SsoDriverResolver from '#services/sso_driver_resolver'
import {
  TWO_FACTOR_CHALLENGE_PATH,
  TWO_FACTOR_PENDING_SESSION_KEY,
} from '#shared/constants/two_factor'
import TwoFactorService from '#services/two_factor_service'
import { totpCode } from '#utils/totp'
import db from '@adonisjs/lucid/services/db'
import type { SsoCallbackDriver, SsoDriverUser } from '#shared/types/sso'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser, createMemberUser } from '#tests/functional/helpers'

/**
 * SSO OIDC Google / Microsoft (#874, étape 1).
 *
 * - La redirection et le contrôle du `state` passent par le **vrai** driver
 *   Ally (identifiants factices de `.env.test`, aucun appel réseau : un
 *   `state` refusé arrête tout avant l'échange du code).
 * - La résolution du compte remplace le driver (`SsoDriverResolver`) pour
 *   jouer le profil rendu par l'IdP.
 */

const flash = (key: string) => i18nManager.locale('en').t(`flash.sso.${key}`)

let ipCounter = 0
/** IP distincte par requête : le throttle par IP du login ne doit pas interférer. */
function nextIp() {
  ipCounter += 1
  return `198.20.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
}

interface FakeDriverState {
  profile: SsoDriverUser
  stateMismatch: boolean
  userCalls: number
}

let fake: FakeDriverState

function swapDriver(profile: Partial<SsoDriverUser> = {}, stateMismatch = false) {
  fake = {
    profile: {
      id: 'google-subject-1',
      name: 'Marin Dupont',
      email: 'marin@port-exemple.fr',
      emailVerificationState: 'verified',
      // Compte Google Workspace du domaine : Google fait autorité sur l'adresse.
      original: { hd: 'port-exemple.fr' },
      ...profile,
    },
    stateMismatch,
    userCalls: 0,
  }
  const driver: SsoCallbackDriver = {
    accessDenied: () => false,
    stateMisMatch: () => fake.stateMismatch,
    hasError: () => false,
    user: async () => {
      fake.userCalls += 1
      return fake.profile
    },
  }
  app.container.swap(SsoDriverResolver, () => {
    const resolver = new SsoDriverResolver()
    resolver.callbackDriver = () => driver
    return resolver
  })
}

async function enterpriseUser(email: string, verified = true): Promise<User> {
  const admin = await createAdminUser('enterprise')
  admin.email = email
  admin.emailVerifiedAt = verified ? DateTime.now() : null
  await admin.save()
  return admin
}

async function orgDomain(user: User): Promise<string | null> {
  const organization = await Organization.findOrFail(user.organizationId!)
  return organization.ssoDomain
}

async function callback(client: ApiClient, provider = 'google') {
  return client
    .get(`/auth/sso/${provider}/callback`)
    .qs({ code: 'auth-code', state: 'state-value' })
    .header('x-forwarded-for', nextIp())
    .redirects(0)
}

test.group('SSO — redirection et contrôle du state (vrai driver)', (group) => {
  group.each.setup(() => truncateDb())

  test('Google : redirige vers l’IdP avec state et pose le cookie chiffré', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/auth/sso/google/redirect')
      .header('x-forwarded-for', nextIp())
      .redirects(0)

    response.assertStatus(302)
    const location = new URL(response.header('location') as string)
    assert.equal(
      location.origin + location.pathname,
      'https://accounts.google.com/o/oauth2/v2/auth'
    )
    assert.equal(location.searchParams.get('client_id'), 'test-google-client-id')
    assert.match(location.searchParams.get('redirect_uri')!, /\/auth\/sso\/google\/callback$/)
    assert.isAtLeast(location.searchParams.get('state')!.length, 16)
    assert.isDefined(response.cookie('google_oauth_state'))
  })

  test('Microsoft : redirige vers le locataire `organizations`', async ({ client, assert }) => {
    const response = await client
      .get('/auth/sso/microsoft/redirect')
      .header('x-forwarded-for', nextIp())
      .redirects(0)

    response.assertStatus(302)
    const location = new URL(response.header('location') as string)
    assert.equal(
      location.origin + location.pathname,
      'https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize'
    )
    assert.includeMembers(location.searchParams.get('scope')!.split(' '), [
      'openid',
      'email',
      'profile',
    ])
    assert.isDefined(response.cookie('microsoft_oauth_state'))
  })

  test('fournisseur inconnu : 404', async ({ client }) => {
    const response = await client.get('/auth/sso/github/redirect').redirects(0)
    response.assertStatus(404)
  })

  test('callback sans cookie de state : refusé, aucune session', async ({ client, assert }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')

    const response = await callback(client)

    response.assertStatus(302)
    response.assertHeader('location', '/login')
    response.assertFlashMessage('error', flash('stateMismatch'))
    await user.refresh()
    assert.isNull(user.lastLoginAt)
    assert.lengthOf(await UserSsoIdentity.all(), 0)
  })

  test('callback dont le state diffère du cookie : refusé', async ({ client }) => {
    const response = await client
      .get('/auth/sso/google/callback')
      .qs({ code: 'auth-code', state: 'forged' })
      .withEncryptedCookie('google_oauth_state', 'expected')
      .header('x-forwarded-for', nextIp())
      .redirects(0)

    response.assertHeader('location', '/login')
    response.assertFlashMessage('error', flash('stateMismatch'))
  })
})

test.group('SSO — résolution du compte (driver simulé)', (group) => {
  group.each.setup(async () => {
    const truncate = await truncateDb()
    return async () => {
      app.container.restore(SsoDriverResolver)
      await truncate()
    }
  })

  test('state refusé : le code n’est jamais échangé', async ({ client, assert }) => {
    swapDriver({}, true)
    const response = await callback(client)
    response.assertFlashMessage('error', flash('stateMismatch'))
    assert.equal(fake.userCalls, 0)
  })

  test('lie un compte Entreprise existant par e-mail vérifié et ouvre la session', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    swapDriver({ email: 'Marin@Port-Exemple.fr' })

    const response = await callback(client)

    response.assertHeader('location', '/dashboard')
    const identity = await UserSsoIdentity.findByOrFail('subject', 'google-subject-1')
    assert.equal(identity.userId, user.id)
    assert.equal(identity.provider, 'google')
    await user.refresh()
    assert.isNotNull(user.lastLoginAt)

    const audits = await AuditLog.query().where('userId', user.id)
    const actions = audits.map((row) => row.action)
    assert.includeMembers(actions, ['auth.sso_linked', 'auth.sso_login', 'login'])
  })

  test('compte suspendu (#1135) : refusé avant toute session', async ({ client, assert }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    user.suspendedAt = DateTime.now()
    await user.save()
    swapDriver()

    const response = await callback(client)

    response.assertHeader('location', '/login')
    response.assertFlashMessage('error', i18nManager.locale('en').t('flash.auth.accountSuspended'))
    await user.refresh()
    assert.isNull(user.lastLoginAt)
  })

  test('une identité déjà liée est retrouvée par son subject', async ({ client, assert }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await UserSsoIdentity.create({
      userId: user.id,
      provider: 'google',
      subject: 'google-subject-1',
      email: 'ancienne@port-exemple.fr',
    })
    // L'adresse a changé chez l'IdP : le subject suffit.
    swapDriver({ email: 'nouvelle@port-exemple.fr' })

    const response = await callback(client)

    response.assertHeader('location', '/dashboard')
    const identities = await UserSsoIdentity.all()
    assert.lengthOf(identities, 1)
    assert.equal(identities[0].email, 'nouvelle@port-exemple.fr')
  })

  test('e-mail non vérifié par l’IdP : aucun compte lié, aucune session', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    swapDriver({ emailVerificationState: 'unverified' })

    const response = await callback(client)

    response.assertHeader('location', '/login')
    response.assertFlashMessage('error', flash('emailNotVerified'))
    assert.lengthOf(await UserSsoIdentity.all(), 0)
    await user.refresh()
    assert.isNull(user.lastLoginAt)
  })

  test('e-mail non vérifié : refusé même pour une identité déjà liée', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await UserSsoIdentity.create({
      userId: user.id,
      provider: 'google',
      subject: 'google-subject-1',
      email: 'marin@port-exemple.fr',
    })
    swapDriver({ emailVerificationState: 'unsupported' })

    const response = await callback(client)

    response.assertFlashMessage('error', flash('emailNotVerified'))
    await user.refresh()
    assert.isNull(user.lastLoginAt)
  })

  test('Google grand public sur une adresse d’entreprise (sans hd) : pas de liaison', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    // Ancien salarié : compte Google grand public créé avec l'adresse pro,
    // `email_verified` toujours vrai, mais Google n'est pas autoritaire.
    swapDriver({ original: {} })

    const response = await callback(client)

    response.assertFlashMessage('error', flash('emailNotVerified'))
    assert.lengthOf(await UserSsoIdentity.all(), 0)
    await user.refresh()
    assert.isNull(user.lastLoginAt)
  })

  test('Google Workspace : une adresse sur un domaine secondaire est liée', async ({
    client,
    assert,
  }) => {
    // `hd` porte le domaine principal du Workspace ; l'adresse peut être sur un
    // domaine secondaire vérifié par la même organisation.
    const user = await enterpriseUser('marin@port-exemple.fr')
    swapDriver({ original: { hd: 'groupe-exemple.com' } })

    const response = await callback(client)

    response.assertHeader('location', '/dashboard')
    const identity = await UserSsoIdentity.findByOrFail('userId', user.id)
    assert.equal(identity.provider, 'google')
  })

  test('Google : une adresse gmail.com vérifiée est liée', async ({ client, assert }) => {
    const user = await enterpriseUser('marin@gmail.com')
    swapDriver({ email: 'marin@gmail.com', original: {} })

    const response = await callback(client)

    response.assertHeader('location', '/dashboard')
    const identity = await UserSsoIdentity.findByOrFail('userId', user.id)
    assert.equal(identity.provider, 'google')
  })

  test('retour en double : le second trouve l’identité créée, pas d’erreur 500', async ({
    client,
    assert,
  }) => {
    const admin = await enterpriseUser('admin@port-exemple.fr')
    await Organization.query()
      .where('id', admin.organizationId!)
      .update({ ssoDomain: 'port-exemple.fr', ssoAutoSignup: true })
    swapDriver({ email: 'nouveau@port-exemple.fr' })

    const [first, second] = await Promise.all([callback(client), callback(client)])

    first.assertHeader('location', '/dashboard')
    second.assertHeader('location', '/dashboard')
    assert.lengthOf(await User.query().where('email', 'nouveau@port-exemple.fr'), 1)
    assert.lengthOf(await UserSsoIdentity.all(), 1)
  })

  test('compte FleetAi dont l’adresse n’est pas confirmée : pas de liaison', async ({
    client,
    assert,
  }) => {
    await enterpriseUser('marin@port-exemple.fr', false)
    swapDriver()

    const response = await callback(client)

    response.assertFlashMessage('error', flash('localAccountNotVerified'))
    assert.lengthOf(await UserSsoIdentity.all(), 0)
  })

  test('plan non Entreprise : refusé, rien n’est lié', async ({ client, assert }) => {
    const user = await createAdminUser('pro')
    swapDriver({ email: user.email, original: { hd: 'example.com' } })

    const response = await callback(client)

    response.assertHeader('location', '/login')
    response.assertFlashMessage('error', flash('planNotAllowed'))
    assert.lengthOf(await UserSsoIdentity.all(), 0)
    await user.refresh()
    assert.isNull(user.lastLoginAt)
  })

  test('identité liée mais organisation repassée en Pro : refusé', async ({ client, assert }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await UserSsoIdentity.create({
      userId: user.id,
      provider: 'google',
      subject: 'google-subject-1',
      email: 'marin@port-exemple.fr',
    })
    await Organization.query().where('id', user.organizationId!).update({ plan: 'pro' })
    swapDriver()

    const response = await callback(client)

    response.assertFlashMessage('error', flash('planNotAllowed'))
    await user.refresh()
    assert.isNull(user.lastLoginAt)
  })

  test('compte inconnu sans inscription par domaine : refusé', async ({ client, assert }) => {
    swapDriver({ email: 'inconnu@ailleurs.example', original: { hd: 'ailleurs.example' } })

    const response = await callback(client)

    response.assertFlashMessage('error', flash('accountNotFound'))
    assert.isNull(await User.findBy('email', 'inconnu@ailleurs.example'))
  })

  test('inscription par domaine : crée un membre vérifié et ouvre la session', async ({
    client,
    assert,
  }) => {
    const admin = await enterpriseUser('admin@port-exemple.fr')
    await Organization.query()
      .where('id', admin.organizationId!)
      .update({ ssoDomain: 'port-exemple.fr', ssoAutoSignup: true })
    swapDriver({ id: 'ms-tenant:oid-42', email: 'nouveau@port-exemple.fr' })

    const response = await callback(client, 'microsoft')

    response.assertHeader('location', '/dashboard')
    const created = await User.findByOrFail('email', 'nouveau@port-exemple.fr')
    assert.equal(created.organizationId, admin.organizationId)
    assert.isNotNull(created.emailVerifiedAt)
    assert.equal(created.fullName, 'Marin Dupont')
    const membership = await OrganizationMembership.findByOrFail('userId', created.id)
    assert.equal(membership.role, 'member')
    const identity = await UserSsoIdentity.findByOrFail('userId', created.id)
    assert.equal(identity.provider, 'microsoft')
    assert.isNotNull(await AuditLog.findBy('action', 'auth.sso_signup'))
  })

  test('inscription par domaine désactivée : aucun compte créé', async ({ client, assert }) => {
    const admin = await enterpriseUser('admin@port-exemple.fr')
    await Organization.query()
      .where('id', admin.organizationId!)
      .update({ ssoDomain: 'port-exemple.fr', ssoAutoSignup: false })
    swapDriver({ email: 'nouveau@port-exemple.fr' })

    const response = await callback(client)

    response.assertFlashMessage('error', flash('accountNotFound'))
    assert.isNull(await User.findBy('email', 'nouveau@port-exemple.fr'))
  })

  test('inscription par domaine sur une organisation Pro : refusée', async ({ client, assert }) => {
    const admin = await enterpriseUser('admin@port-exemple.fr')
    await Organization.query()
      .where('id', admin.organizationId!)
      .update({ ssoDomain: 'port-exemple.fr', ssoAutoSignup: true, plan: 'pro' })
    swapDriver({ email: 'nouveau@port-exemple.fr' })

    const response = await callback(client)

    response.assertFlashMessage('error', flash('planNotAllowed'))
    assert.isNull(await User.findBy('email', 'nouveau@port-exemple.fr'))
  })

  test('compte avec 2FA FleetAi : second facteur exigé, session non ouverte', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await User.query()
      .where('id', user.id)
      .update({ twoFactorSecret: 'data.secret', twoFactorConfirmedAt: DateTime.now().toSQL() })
    swapDriver()

    const response = await callback(client)

    response.assertHeader('location', TWO_FACTOR_CHALLENGE_PATH)
    await user.refresh()
    assert.isNull(user.lastLoginAt)
    // Second facteur pas encore passé : aucune connexion SSO journalisée.
    assert.isNull(await AuditLog.findBy('action', 'auth.sso_login'))
    const identity = await UserSsoIdentity.findByOrFail('userId', user.id)
    assert.isNull(identity.lastLoginAt)
  })

  test('2FA validée : la connexion SSO est journalisée après le code', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await UserSsoIdentity.create({
      userId: user.id,
      provider: 'google',
      subject: 'google-subject-1',
      email: 'marin@port-exemple.fr',
    })
    const twoFactor = await app.container.make(TwoFactorService)
    const setup = await twoFactor.beginSetup(user)
    await twoFactor.confirmSetup(user, totpCode(setup.secret))
    await db
      .from('users')
      .where('id', user.id)
      .update({ two_factor_last_used_step: null, sessions_valid_after: null })

    const response = await client
      .post('/login/2fa')
      .withSession({
        [TWO_FACTOR_PENDING_SESSION_KEY]: {
          userId: user.id,
          remember: false,
          expiresAt: DateTime.now().plus({ minutes: 5 }).toISO(),
          sso: { provider: 'google', subject: 'google-subject-1', resolution: 'existing_identity' },
        },
      })
      .header('x-forwarded-for', nextIp())
      .form({ code: totpCode(setup.secret) })
      .redirects(0)

    response.assertHeader('location', '/dashboard')
    const audit = await AuditLog.findByOrFail('action', 'auth.sso_login')
    assert.equal(audit.userId, user.id)
    const identity = await UserSsoIdentity.findByOrFail('userId', user.id)
    assert.isNotNull(identity.lastLoginAt)
  })

  test('organisation courante en Pro : bascule vers l’organisation Entreprise du compte', async ({
    client,
    assert,
  }) => {
    const enterpriseAdmin = await enterpriseUser('admin@port-exemple.fr')
    const user = await createAdminUser('pro')
    user.email = 'marin@port-exemple.fr'
    await user.save()
    await OrganizationMembership.create({
      userId: user.id,
      organizationId: enterpriseAdmin.organizationId!,
      role: 'member',
    })
    swapDriver()

    const response = await callback(client)

    response.assertHeader('location', '/dashboard')
    await user.refresh()
    assert.equal(user.organizationId, enterpriseAdmin.organizationId)
    assert.isNotNull(user.lastLoginAt)
  })

  test('la connexion réussie date l’identité et journalise auth.sso_login', async ({
    client,
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    swapDriver()

    await callback(client)

    const identity = await UserSsoIdentity.findByOrFail('userId', user.id)
    assert.isNotNull(identity.lastLoginAt)
    const audit = await AuditLog.findByOrFail('action', 'auth.sso_login')
    assert.deepEqual(audit.metadata, { provider: 'google', resolution: 'linked_by_email' })
  })
})

test.group('SSO — réglages de l’organisation', (group) => {
  group.each.setup(() => truncateDb())

  async function enterpriseAdmin(email = 'admin@port-exemple.fr') {
    return enterpriseUser(email)
  }

  test('enregistre le domaine et l’inscription par domaine, avec audit', async ({
    client,
    assert,
  }) => {
    const admin = await enterpriseAdmin()

    const response = await client
      .put('/settings/org/sso')
      .loginAs(admin)
      .form({ domain: '@Port-Exemple.fr', autoSignup: 'on' })
      .redirects(0)

    response.assertFlashMessage('success', flash('settingsSaved'))
    const org = await Organization.findOrFail(admin.organizationId!)
    assert.equal(org.ssoDomain, 'port-exemple.fr')
    assert.isTrue(org.ssoAutoSignup)
    const audit = await AuditLog.findByOrFail('action', 'sso.config_changed')
    assert.equal(audit.userId, admin.id)
  })

  test('un admin d’un autre domaine coupe l’inscription sans retirer le domaine', async ({
    client,
    assert,
  }) => {
    const owner = await enterpriseAdmin()
    await Organization.query()
      .where('id', owner.organizationId!)
      .update({ ssoDomain: 'port-exemple.fr', ssoAutoSignup: true })
    const other = await UserFactory.merge({
      organizationId: owner.organizationId!,
      email: 'bob@groupe-exemple.fr',
    }).create()
    await OrganizationMembership.create({
      userId: other.id,
      organizationId: owner.organizationId!,
      role: 'admin',
    })

    const response = await client
      .put('/settings/org/sso')
      .loginAs(other)
      .form({ domain: 'port-exemple.fr' })
      .redirects(0)

    response.assertFlashMessage('success', flash('settingsSaved'))
    const org = await Organization.findOrFail(owner.organizationId!)
    assert.equal(org.ssoDomain, 'port-exemple.fr')
    assert.isFalse(org.ssoAutoSignup)
  })

  test('plan Pro : refusé', async ({ client, assert }) => {
    const admin = await createAdminUser('pro')

    const response = await client
      .put('/settings/org/sso')
      .loginAs(admin)
      .form({ domain: 'example.com', autoSignup: 'on' })
      .redirects(0)

    response.assertFlashMessage('error', flash('settingsPlan'))
    const org = await Organization.findOrFail(admin.organizationId!)
    assert.isNull(org.ssoDomain)
    assert.isFalse(org.ssoAutoSignup)
  })

  test('messagerie grand public : refusée', async ({ client, assert }) => {
    const admin = await enterpriseAdmin('admin@gmail.com')

    const response = await client
      .put('/settings/org/sso')
      .loginAs(admin)
      .form({ domain: 'gmail.com', autoSignup: 'on' })
      .redirects(0)

    response.assertFlashMessage('error', flash('publicDomain'))
    assert.isNull(await orgDomain(admin))
  })

  test('domaine étranger à l’adresse de l’administrateur : refusé', async ({ client, assert }) => {
    const admin = await enterpriseAdmin()

    const response = await client
      .put('/settings/org/sso')
      .loginAs(admin)
      .form({ domain: 'concurrent.example', autoSignup: 'on' })
      .redirects(0)

    response.assertFlashMessage('error', flash('domainNotOwned'))
    assert.isNull(await orgDomain(admin))
  })

  test('domaine déjà pris par une autre organisation : refusé', async ({ client, assert }) => {
    const other = await enterpriseAdmin('autre@port-exemple.fr')
    await Organization.query()
      .where('id', other.organizationId!)
      .update({ ssoDomain: 'port-exemple.fr' })
    const admin = await enterpriseAdmin()

    const response = await client
      .put('/settings/org/sso')
      .loginAs(admin)
      .form({ domain: 'port-exemple.fr' })
      .redirects(0)

    response.assertFlashMessage('error', flash('domainTaken'))
    assert.isNull(await orgDomain(admin))
  })

  test('un membre non admin ne peut pas modifier les réglages', async ({ client, assert }) => {
    const admin = await enterpriseAdmin()
    const member = await createMemberUser(admin.organizationId!)

    await client
      .put('/settings/org/sso')
      .loginAs(member)
      .form({ domain: 'port-exemple.fr' })
      .redirects(0)

    assert.isNull(await orgDomain(admin))
  })

  test('la page /settings/org expose les réglages SSO', async ({ client, assert }) => {
    const admin = await enterpriseAdmin()

    const page = await client.get('/settings/org').loginAs(admin).withInertia()

    page.assertStatus(200)
    assert.deepEqual(page.inertiaProps.sso, {
      available: true,
      domain: null,
      autoSignup: false,
      providers: ['google', 'microsoft'],
    })
  })

  test('la page /login liste les fournisseurs configurés', async ({ client, assert }) => {
    const page = await client.get('/login').withInertia()
    assert.deepEqual(page.inertiaProps.ssoProviders, ['google', 'microsoft'])
  })
})

test.group('SSO — purge du compte', (group) => {
  group.each.setup(() => truncateDb())

  test('l’anonymisation supprime les identités SSO (ancienne adresse comprise)', async ({
    assert,
  }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await UserSsoIdentity.create({
      userId: user.id,
      provider: 'google',
      subject: 'google-subject-1',
      email: 'marin@port-exemple.fr',
    })

    const service = await app.container.make(AccountService)
    await service.anonymize(user)

    assert.lengthOf(await UserSsoIdentity.all(), 0)
  })

  test('l’export des données personnelles liste les identités SSO', async ({ assert }) => {
    const user = await enterpriseUser('marin@port-exemple.fr')
    await UserSsoIdentity.create({
      userId: user.id,
      provider: 'microsoft',
      subject: 'tenant:oid',
      email: 'marin@port-exemple.fr',
    })

    const service = await app.container.make(AccountService)
    const data = await service.exportData(user)

    assert.lengthOf(data.ssoIdentities, 1)
    assert.include(data.ssoIdentities[0], {
      provider: 'microsoft',
      subject: 'tenant:oid',
      email: 'marin@port-exemple.fr',
    })
  })
})
