import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import AiTokenUsage from '#models/ai_token_usage'
import FeatureFlagOverride from '#models/feature_flag_override'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import OrganizationModule from '#models/organization_module'
import type User from '#models/user'
import { BoatFactory } from '#database/factories/boat_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SubscriptionFactory } from '#database/factories/subscription_factory'
import { UserFactory } from '#database/factories/user_factory'
import { ADMIN_ORGANIZATIONS_PER_PAGE } from '#shared/constants/admin'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import type {
  AdminOrganizationDetail,
  AdminOrganizationFilters,
  AdminOrganizationsPaginated,
} from '#shared/types/admin'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Écran Organisations du back-office plateforme (#1123) : liste et fiche en
 * lecture seule, réservées aux comptes `is_platform_admin` (404 pour tout
 * autre), démo publique exclue.
 */

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

test.group('Admin — organisations : accès (#1123)', (group) => {
  group.each.setup(() => truncateDb())

  for (const path of ['/admin/organizations', '/admin/organizations/1']) {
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
    const response = await client.get('/admin/organizations').loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/organizations/index')
    const filters = response.inertiaProps.filters as AdminOrganizationFilters
    assert.deepEqual(filters, { q: '', plan: '', deletion: '', page: 1 })
  })
})

test.group('Admin — organisations : liste (#1123)', (group) => {
  group.each.setup(() => truncateDb())

  test('rend compteurs, abonnement et dates, démo exclue', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.merge({
      name: 'Marina Bleue',
      plan: 'pro',
      storageUsedBytes: 2048,
    }).create()
    await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG, name: 'Démo' }).create()
    const member = await UserFactory.create()
    const other = await UserFactory.create()
    await OrganizationMembership.createMany([
      { userId: member.id, organizationId: org.id, role: 'admin' },
      { userId: other.id, organizationId: org.id, role: 'member' },
    ])
    await BoatFactory.merge({ organizationId: org.id }).create()
    await BoatFactory.merge({ organizationId: org.id, deletedAt: DateTime.now() }).create()
    await SubscriptionFactory.merge({ organizationId: org.id, status: 'past_due' }).create()

    const response = await client.get('/admin/organizations').loginAs(admin).withInertia()
    const { data, meta } = response.inertiaProps.organizations as AdminOrganizationsPaginated

    assert.equal(meta.total, 1)
    assert.lengthOf(data, 1)
    assert.containsSubset(data[0], {
      id: org.id,
      name: 'Marina Bleue',
      plan: 'pro',
      subscriptionStatus: 'past_due',
      memberCount: 2,
      boatCount: 1,
      storageUsedBytes: 2048,
      deletionRequestedAt: null,
    })
    assert.isString(data[0].createdAt)
  })

  test('recherche par nom ou slug, insensible à la casse', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await OrganizationFactory.merge({ name: 'Marina Bleue', slug: 'marina-bleue' }).create()
    await OrganizationFactory.merge({ name: 'École de voile', slug: 'glenans-sud' }).create()
    await OrganizationFactory.merge({ name: 'Loueur 100%', slug: 'loueur' }).create()

    const names = async (q: string) => {
      const response = await client
        .get('/admin/organizations')
        .qs({ q })
        .loginAs(admin)
        .withInertia()
      const { data } = response.inertiaProps.organizations as AdminOrganizationsPaginated
      return data.map((row) => row.name)
    }

    assert.deepEqual(await names('MARINA'), ['Marina Bleue'])
    assert.deepEqual(await names('glenans'), ['École de voile'])
    // `%` est échappé : il ne joue pas le joker.
    assert.deepEqual(await names('100%'), ['Loueur 100%'])
  })

  test('filtre par plan et par suppression programmée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await OrganizationFactory.merge({ name: 'Starter', plan: 'starter' }).create()
    await OrganizationFactory.merge({ name: 'Pro', plan: 'pro' }).create()
    await OrganizationFactory.merge({
      name: 'Pro en partance',
      plan: 'pro',
      deletionRequestedAt: DateTime.now(),
    }).create()

    const names = async (qs: Record<string, string>) => {
      const response = await client.get('/admin/organizations').qs(qs).loginAs(admin).withInertia()
      const { data } = response.inertiaProps.organizations as AdminOrganizationsPaginated
      return data.map((row) => row.name).sort()
    }

    assert.deepEqual(await names({ plan: 'pro' }), ['Pro', 'Pro en partance'])
    assert.deepEqual(await names({ deletion: 'pending' }), ['Pro en partance'])
    assert.deepEqual(await names({ plan: 'pro', deletion: 'none' }), ['Pro'])
  })

  test('une valeur de filtre inconnue est ignorée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await OrganizationFactory.createMany(2)

    const response = await client
      .get('/admin/organizations')
      .qs({ plan: 'gold', deletion: 'maybe', page: '-3' })
      .loginAs(admin)
      .withInertia()

    const filters = response.inertiaProps.filters as AdminOrganizationFilters
    assert.deepEqual(filters, { q: '', plan: '', deletion: '', page: 1 })
    const { meta } = response.inertiaProps.organizations as AdminOrganizationsPaginated
    assert.equal(meta.total, 2)
  })

  test('pagine, les plus récentes d’abord', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const base = DateTime.now().minus({ days: 60 })
    const total = ADMIN_ORGANIZATIONS_PER_PAGE + 2
    for (let index = 0; index < total; index++) {
      const org = await OrganizationFactory.merge({ name: `Org ${index}` }).create()
      await Organization.query()
        .where('id', org.id)
        .update({ created_at: base.plus({ days: index }).toSQL() })
    }

    const first = await client.get('/admin/organizations').loginAs(admin).withInertia()
    const page1 = first.inertiaProps.organizations as AdminOrganizationsPaginated
    assert.equal(page1.meta.lastPage, 2)
    assert.lengthOf(page1.data, ADMIN_ORGANIZATIONS_PER_PAGE)
    assert.equal(page1.data[0].name, `Org ${total - 1}`)

    const second = await client
      .get('/admin/organizations')
      .qs({ page: 2 })
      .loginAs(admin)
      .withInertia()
    const page2 = second.inertiaProps.organizations as AdminOrganizationsPaginated
    assert.deepEqual(
      page2.data.map((row) => row.name),
      ['Org 1', 'Org 0']
    )
  })
})

test.group('Admin — organisations : fiche (#1123)', (group) => {
  group.each.setup(() => truncateDb())

  test('rend identité, abonnement, modules, membres, compteurs et exceptions', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.merge({
      name: 'Marina Bleue',
      plan: 'pro',
      type: 'marina',
      fleetSize: '5-20',
      requireTwoFactor: true,
    }).create()
    const owner = await UserFactory.merge({ fullName: 'Ada Lovelace' }).create()
    await OrganizationMembership.create({ userId: owner.id, organizationId: org.id, role: 'admin' })
    await SubscriptionFactory.merge({
      organizationId: org.id,
      status: 'active',
      planTier: 'pro',
      billingInterval: 'year',
      cancelAtPeriodEnd: true,
    }).create()
    await OrganizationModule.create({ organizationId: org.id, module: 'charter' })
    await BoatFactory.merge({ organizationId: org.id }).create()
    const month = DateTime.now().toFormat('yyyy-MM')
    await AiTokenUsage.create({
      organizationId: org.id,
      month,
      tokensUsed: 1234,
      byokTokensUsed: 56,
    })
    await FeatureFlagOverride.create({
      organizationId: org.id,
      flag: 'csvImport',
      enabled: true,
      updatedBy: admin.id,
    })

    const response = await client.get(`/admin/organizations/${org.id}`).loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/organizations/show')
    const detail = response.inertiaProps.organization as AdminOrganizationDetail
    assert.containsSubset(detail, {
      id: org.id,
      name: 'Marina Bleue',
      plan: 'pro',
      type: 'marina',
      fleetSize: '5-20',
      requireTwoFactor: true,
      deletionRequestedAt: null,
      boatCount: 1,
      aiTokens: { month, used: 1234, byokUsed: 56 },
      modules: [{ module: 'charter', source: 'subscription', quantity: 1 }],
    })
    assert.containsSubset(detail.subscription, {
      status: 'active',
      planTier: 'pro',
      billingInterval: 'year',
      cancelAtPeriodEnd: true,
      offered: null,
    })
    assert.deepEqual(
      detail.members.map(({ userId, fullName, email, role }) => ({
        userId,
        fullName,
        email,
        role,
      })),
      [{ userId: owner.id, fullName: 'Ada Lovelace', email: owner.email, role: 'admin' }]
    )
    assert.lengthOf(detail.flagOverrides, 1)
    assert.containsSubset(detail.flagOverrides[0], { flag: 'csvImport', enabled: true })
    assert.isNotEmpty(detail.flagOverrides[0].label)
    assert.notEqual(detail.flagOverrides[0].label, 'featureFlags.flags.csvImport.label')
  })

  test('aucune donnée sensible des membres dans les props', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.create()
    const member = await UserFactory.create()
    await OrganizationMembership.create({
      userId: member.id,
      organizationId: org.id,
      role: 'member',
    })

    const response = await client.get(`/admin/organizations/${org.id}`).loginAs(admin).withInertia()
    const detail = response.inertiaProps.organization as AdminOrganizationDetail

    assert.sameMembers(Object.keys(detail.members[0]), [
      'userId',
      'fullName',
      'email',
      'role',
      'joinedAt',
    ])
    assert.isNull(detail.subscription)
  })

  test('organisation absente ou démo : retour à la liste avec un message', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const demo = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()

    for (const id of [demo.id, demo.id + 999]) {
      const response = await client.get(`/admin/organizations/${id}`).loginAs(admin).redirects(0)
      response.assertStatus(302)
      assert.equal(response.header('location'), '/admin/organizations')
      response.assertFlashMessage('error', 'Organization not found.')
    }
  })
})
