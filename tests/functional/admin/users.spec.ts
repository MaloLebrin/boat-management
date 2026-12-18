import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import UserSession from '#models/user_session'
import UserSsoIdentity from '#models/user_sso_identity'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { ADMIN_USERS_PER_PAGE } from '#shared/constants/admin'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { AdminUserDetail, AdminUserFilters, AdminUsersPaginated } from '#shared/types/admin'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Écran Utilisateurs du back-office plateforme (#1124) : liste et fiche en
 * lecture seule, réservées aux comptes `is_platform_admin` (404 pour tout
 * autre), compte démo exclu, comptes anonymisés exclus par défaut.
 */

const DEFAULT_FILTERS: AdminUserFilters = {
  q: '',
  twoFactor: '',
  sso: '',
  platformAdmin: '',
  anonymized: '',
  suspended: '',
  page: 1,
}

/** Champs que la fiche a le droit d'exposer : rien d'autre ne doit sortir. */
const DETAIL_KEYS = [
  'id',
  'fullName',
  'email',
  'locale',
  'emailVerifiedAt',
  'twoFactorEnabled',
  'isPlatformAdmin',
  'createdAt',
  'lastLoginAt',
  'deletionRequestedAt',
  'anonymizedAt',
  'suspendedAt',
  'deletionScheduledFor',
  'deletionBlockedBy',
  'memberships',
  'ssoIdentities',
  'sessions',
]

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.merge({ fullName: 'Zoé Admin' }).create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

async function enableTwoFactor(user: User): Promise<void> {
  await User.query()
    .where('id', user.id)
    .update({ twoFactorSecret: 'data.secret', twoFactorConfirmedAt: DateTime.now().toSQL() })
}

async function linkSso(user: User, provider: 'google' | 'microsoft' = 'google') {
  return UserSsoIdentity.create({
    userId: user.id,
    provider,
    subject: `subject-${randomUUID()}`,
    email: user.email,
  })
}

async function openSession(user: User, lastSeenAt: DateTime, revokedAt: DateTime | null = null) {
  return UserSession.create({
    id: randomUUID(),
    userId: user.id,
    rememberMeTokenId: null,
    ipAddress: '198.51.100.1',
    userAgent: 'Mozilla/5.0',
    lastSeenAt,
    revokedAt,
  })
}

async function listEmails(
  client: ApiClient,
  admin: User,
  qs: Record<string, string> = {}
): Promise<string[]> {
  const response = await client.get('/admin/users').qs(qs).loginAs(admin).withInertia()
  const { data } = response.inertiaProps.users as AdminUsersPaginated
  return data.map((row) => row.email).sort()
}

test.group('Admin — utilisateurs : accès (#1124)', (group) => {
  group.each.setup(() => truncateDb())

  for (const path of ['/admin/users', '/admin/users/1']) {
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
    const response = await client.get('/admin/users').loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/users/index')
    assert.deepEqual(response.inertiaProps.filters as AdminUserFilters, DEFAULT_FILTERS)
  })
})

test.group('Admin — utilisateurs : liste (#1124)', (group) => {
  group.each.setup(() => truncateDb())

  test('rend organisations, 2FA, SSO et dates ; démo et anonymisés exclus', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.merge({ name: 'Marina Bleue' }).create()
    const demoOrg = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()
    const ada = await UserFactory.merge({
      fullName: 'Ada Lovelace',
      email: 'ada@example.test',
      lastLoginAt: DateTime.now(),
    }).create()
    await OrganizationMembership.createMany([
      { userId: ada.id, organizationId: org.id, role: 'admin' },
      { userId: ada.id, organizationId: demoOrg.id, role: 'member' },
    ])
    await enableTwoFactor(ada)
    await linkSso(ada)
    await UserFactory.merge({ email: DEMO_EMAIL }).create()
    await UserFactory.merge({ anonymizedAt: DateTime.now() }).create()

    const response = await client.get('/admin/users').qs({ q: 'ada@' }).loginAs(admin).withInertia()
    const { data, meta } = response.inertiaProps.users as AdminUsersPaginated

    assert.equal(meta.total, 1)
    assert.containsSubset(data[0], {
      id: ada.id,
      fullName: 'Ada Lovelace',
      email: 'ada@example.test',
      organizations: [{ id: org.id, name: 'Marina Bleue' }],
      twoFactorEnabled: true,
      hasSso: true,
      isPlatformAdmin: false,
      anonymizedAt: null,
    })
    assert.isString(data[0].lastLoginAt)
    assert.isString(data[0].createdAt)

    const all = await listEmails(client, admin)
    assert.sameMembers(all, [admin.email, 'ada@example.test'])
  })

  test('aucune donnée sensible dans les lignes', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get('/admin/users').loginAs(admin).withInertia()
    const { data } = response.inertiaProps.users as AdminUsersPaginated

    assert.sameMembers(Object.keys(data[0]), [
      'id',
      'fullName',
      'email',
      'organizations',
      'twoFactorEnabled',
      'hasSso',
      'isPlatformAdmin',
      'lastLoginAt',
      'createdAt',
      'anonymizedAt',
      'suspendedAt',
      'deletionScheduledFor',
    ])
  })

  test('recherche par e-mail ou nom, insensible à la casse, `%` échappé', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await UserFactory.merge({ email: 'skipper@marina.test', fullName: 'Jean Martin' }).create()
    await UserFactory.merge({ email: 'meca@chantier.test', fullName: 'Lou 100% Méca' }).create()

    assert.deepEqual(await listEmails(client, admin, { q: 'MARINA.TEST' }), ['skipper@marina.test'])
    assert.deepEqual(await listEmails(client, admin, { q: 'martin' }), ['skipper@marina.test'])
    assert.deepEqual(await listEmails(client, admin, { q: '100%' }), ['meca@chantier.test'])
  })

  test('filtre par 2FA, SSO et admin plateforme', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const secured = await UserFactory.merge({ email: 'secured@example.test' }).create()
    await enableTwoFactor(secured)
    const sso = await UserFactory.merge({ email: 'sso@example.test' }).create()
    await linkSso(sso, 'microsoft')
    // Secret posé sans confirmation : la 2FA n'est pas active.
    const pending = await UserFactory.merge({ email: 'pending@example.test' }).create()
    await User.query().where('id', pending.id).update({ twoFactorSecret: 'data.secret' })

    assert.deepEqual(await listEmails(client, admin, { twoFactor: 'yes' }), [
      'secured@example.test',
    ])
    assert.sameMembers(await listEmails(client, admin, { twoFactor: 'no' }), [
      admin.email,
      'sso@example.test',
      'pending@example.test',
    ])
    assert.deepEqual(await listEmails(client, admin, { sso: 'yes' }), ['sso@example.test'])
    assert.notInclude(await listEmails(client, admin, { sso: 'no' }), 'sso@example.test')
    assert.deepEqual(await listEmails(client, admin, { platformAdmin: 'yes' }), [admin.email])
    assert.notInclude(await listEmails(client, admin, { platformAdmin: 'no' }), admin.email)
  })

  test('comptes anonymisés : inclus ou seuls sur demande', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await UserFactory.merge({
      email: 'deleted-user-1@anonymized.test',
      anonymizedAt: DateTime.now(),
    }).create()

    assert.sameMembers(await listEmails(client, admin, { anonymized: 'include' }), [
      admin.email,
      'deleted-user-1@anonymized.test',
    ])
    assert.deepEqual(await listEmails(client, admin, { anonymized: 'only' }), [
      'deleted-user-1@anonymized.test',
    ])
  })

  test('une valeur de filtre inconnue est ignorée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client
      .get('/admin/users')
      .qs({ twoFactor: 'maybe', sso: 'x', platformAdmin: 'true', anonymized: 'all', page: '-3' })
      .loginAs(admin)
      .withInertia()

    assert.deepEqual(response.inertiaProps.filters as AdminUserFilters, DEFAULT_FILTERS)
  })

  test('pagine, les plus récents d’abord', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await User.query()
      .where('id', admin.id)
      .update({ created_at: DateTime.now().minus({ years: 1 }).toSQL() })
    const base = DateTime.now().minus({ days: 60 })
    const total = ADMIN_USERS_PER_PAGE + 1
    for (let index = 0; index < total; index++) {
      const user = await UserFactory.merge({ email: `u${index}@example.test` }).create()
      await User.query()
        .where('id', user.id)
        .update({ created_at: base.plus({ days: index }).toSQL() })
    }

    const first = await client.get('/admin/users').loginAs(admin).withInertia()
    const page1 = first.inertiaProps.users as AdminUsersPaginated
    assert.equal(page1.meta.lastPage, 2)
    assert.lengthOf(page1.data, ADMIN_USERS_PER_PAGE)
    assert.equal(page1.data[0].email, `u${total - 1}@example.test`)

    const second = await client.get('/admin/users').qs({ page: 2 }).loginAs(admin).withInertia()
    const page2 = second.inertiaProps.users as AdminUsersPaginated
    assert.deepEqual(
      page2.data.map((row) => row.email),
      ['u0@example.test', admin.email]
    )
  })
})

test.group('Admin — utilisateurs : fiche (#1124)', (group) => {
  group.each.setup(() => truncateDb())

  test('rend compte, organisations, 2FA, SSO et sessions actives', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.merge({ name: 'Marina Bleue', plan: 'pro' }).create()
    const demoOrg = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()
    const user = await UserFactory.merge({
      fullName: 'Ada Lovelace',
      locale: 'fr',
      lastLoginAt: DateTime.now(),
    }).create()
    await OrganizationMembership.createMany([
      { userId: user.id, organizationId: org.id, role: 'mechanic' },
      { userId: user.id, organizationId: demoOrg.id, role: 'member' },
    ])
    await enableTwoFactor(user)
    await linkSso(user, 'google')
    const recent = DateTime.now().minus({ hours: 2 })
    await openSession(user, recent)
    await openSession(user, DateTime.now().minus({ days: 3 }))
    await openSession(user, DateTime.now(), DateTime.now())
    await openSession(user, DateTime.now().minus({ days: 90 }))

    const response = await client.get(`/admin/users/${user.id}`).loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/users/show')
    const detail = response.inertiaProps.user as AdminUserDetail
    assert.sameMembers(Object.keys(detail), DETAIL_KEYS)
    assert.containsSubset(detail, {
      id: user.id,
      fullName: 'Ada Lovelace',
      email: user.email,
      locale: 'fr',
      twoFactorEnabled: true,
      isPlatformAdmin: false,
      deletionRequestedAt: null,
      anonymizedAt: null,
    })
    assert.isString(detail.emailVerifiedAt)
    assert.isString(detail.lastLoginAt)
    assert.deepEqual(
      detail.memberships.map(({ organizationId, name, plan, role }) => ({
        organizationId,
        name,
        plan,
        role,
      })),
      [{ organizationId: org.id, name: 'Marina Bleue', plan: 'pro', role: 'mechanic' }]
    )
    assert.lengthOf(detail.ssoIdentities, 1)
    assert.sameMembers(Object.keys(detail.ssoIdentities[0]), [
      'provider',
      'linkedAt',
      'lastLoginAt',
    ])
    assert.equal(detail.ssoIdentities[0].provider, 'google')
    assert.equal(detail.sessions.active, 2)
    assert.equal(
      DateTime.fromISO(detail.sessions.lastSeenAt!).toSeconds().toFixed(0),
      recent.toSeconds().toFixed(0)
    )
  })

  test('aucun secret dans la réponse, même brute', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await UserFactory.create()
    await enableTwoFactor(user)
    const identity = await linkSso(user)

    const response = await client.get(`/admin/users/${user.id}`).loginAs(admin).withInertia()
    const body = JSON.stringify(response.inertiaProps)

    assert.notInclude(body, 'data.secret')
    assert.notInclude(body, identity.subject)
    assert.notInclude(body, user.password)
  })

  test('compte sans organisation ni session, e-mail non vérifié, admin plateforme', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get(`/admin/users/${admin.id}`).loginAs(admin).withInertia()
    const detail = response.inertiaProps.user as AdminUserDetail

    assert.isTrue(detail.isPlatformAdmin)
    assert.isFalse(detail.twoFactorEnabled)
    assert.deepEqual(detail.memberships, [])
    assert.deepEqual(detail.ssoIdentities, [])

    const unverified = await UserFactory.merge({ emailVerifiedAt: null }).create()
    const other = await client.get(`/admin/users/${unverified.id}`).loginAs(admin).withInertia()
    const otherDetail = other.inertiaProps.user as AdminUserDetail
    assert.isNull(otherDetail.emailVerifiedAt)
    assert.deepEqual(otherDetail.sessions, { active: 0, lastSeenAt: null })
  })

  test('un compte anonymisé reste consultable', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await UserFactory.merge({ anonymizedAt: DateTime.now() }).create()

    const response = await client.get(`/admin/users/${user.id}`).loginAs(admin).withInertia()
    response.assertStatus(200)
    assert.isString((response.inertiaProps.user as AdminUserDetail).anonymizedAt)
  })

  test('compte absent ou démo : retour à la liste avec un message', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const demo = await UserFactory.merge({ email: DEMO_EMAIL }).create()

    for (const id of [demo.id, demo.id + 999]) {
      const response = await client.get(`/admin/users/${id}`).loginAs(admin).redirects(0)
      response.assertStatus(302)
      assert.equal(response.header('location'), '/admin/users')
      response.assertFlashMessage('error', 'User not found.')
    }
  })
})
