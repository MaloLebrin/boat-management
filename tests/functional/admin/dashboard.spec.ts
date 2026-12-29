import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import AiTokenUsage from '#models/ai_token_usage'
import ContactMessage from '#models/contact_message'
import Organization from '#models/organization'
import AdminDashboardService from '#services/admin_dashboard_service'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SubscriptionFactory } from '#database/factories/subscription_factory'
import { UserFactory } from '#database/factories/user_factory'
import { CONTACT_SUBJECTS } from '#shared/types/contact'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { AdminDashboardOverview, AdminRecentOrganization } from '#shared/types/admin'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'
import User from '#models/user'

/**
 * Accueil du back-office plateforme `/admin` (#1121) : réservé aux comptes
 * `is_platform_admin`, 404 pour tout autre — anonyme et admin d'organisation
 * compris. Indicateurs en lecture seule, toutes organisations confondues.
 */

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

test.group('Admin — tableau de bord : accès (#1121)', (group) => {
  group.each.setup(() => truncateDb())

  test('un visiteur anonyme reçoit 404, sans redirection vers /login', async ({ client }) => {
    const response = await client.get('/admin').redirects(0)
    response.assertStatus(404)
  })

  test('un admin d’organisation reçoit 404', async ({ client }) => {
    const orgAdmin = await createAdminUser('enterprise')
    const response = await client.get('/admin').loginAs(orgAdmin).redirects(0)
    response.assertStatus(404)
  })

  test('un admin plateforme voit le tableau de bord', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get('/admin').loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/dashboard')
    assert.equal(response.inertiaProps.recentDays, 30)
  })
})

test.group('Admin — prop partagée isPlatformAdmin (#1121)', (group) => {
  group.each.setup(() => truncateDb())

  test('présente pour un admin plateforme', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get('/admin').loginAs(admin).withInertia()
    assert.isTrue(response.inertiaProps.isPlatformAdmin)
  })

  test('absente pour tout autre compte, admin d’organisation compris', async ({
    client,
    assert,
  }) => {
    const orgAdmin = await createAdminUser('pro')
    const response = await client.get('/settings/me').loginAs(orgAdmin).withInertia()
    response.assertStatus(200)
    assert.notProperty(response.inertiaProps, 'isPlatformAdmin')
  })
})

test.group('Admin — indicateurs du tableau de bord (#1121)', (group) => {
  group.each.setup(() => truncateDb())

  test('compte organisations, utilisateurs, abonnements, bateaux, contact et IA', async ({
    assert,
  }) => {
    const now = DateTime.now()
    const old = now.minus({ days: 90 })

    const starter = await OrganizationFactory.merge({ plan: 'starter' }).create()
    const pro = await OrganizationFactory.merge({ plan: 'pro' }).create()
    const enterprise = await OrganizationFactory.merge({
      plan: 'enterprise',
      deletionRequestedAt: now,
    }).create()
    // Organisation ancienne : comptée au total, pas dans les récentes.
    await Organization.query().where('id', starter.id).update({ created_at: old.toSQL() })

    await UserFactory.merge({ organizationId: pro.id, lastLoginAt: now }).create()
    const oldUser = await UserFactory.merge({ organizationId: starter.id }).create()
    await User.query().where('id', oldUser.id).update({ created_at: old.toSQL() })
    // Compte anonymisé : n'est plus un utilisateur.
    await UserFactory.merge({ anonymizedAt: now, lastLoginAt: now }).create()

    await SubscriptionFactory.merge({ organizationId: pro.id, status: 'active' }).create()
    await SubscriptionFactory.merge({
      organizationId: enterprise.id,
      status: 'past_due',
    }).create()

    await BoatFactory.merge({ organizationId: pro.id }).create()
    await BoatFactory.merge({ organizationId: pro.id, deletedAt: now }).create()

    const contactMessage = {
      subject: CONTACT_SUBJECTS[0],
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.test',
      message: 'Bonjour',
      locale: 'fr',
    }
    await ContactMessage.create(contactMessage)
    // Message hors fenêtre : pas compté.
    const oldMessage = await ContactMessage.create(contactMessage)
    await ContactMessage.query().where('id', oldMessage.id).update({ created_at: old.toSQL() })

    await SimulatorLeadFactory.create()
    await SimulatorLeadFactory.merge({ createdAt: old }).create()

    const service = await app.container.make(AdminDashboardService)
    const month = now.toFormat('yyyy-MM')
    await AiTokenUsage.create({ organizationId: pro.id, month, tokensUsed: 1200 })
    await AiTokenUsage.create({
      organizationId: enterprise.id,
      month,
      tokensUsed: 300,
      byokTokensUsed: 80,
    })
    await AiTokenUsage.create({
      organizationId: pro.id,
      month: now.minus({ months: 1 }).toFormat('yyyy-MM'),
      tokensUsed: 9999,
    })

    const overview: AdminDashboardOverview = await service.overview(now)

    assert.deepEqual(overview.organizations, {
      total: 3,
      newRecently: 2,
      byPlan: { starter: 1, pro: 1, enterprise: 1 },
      pendingDeletion: 1,
    })
    assert.deepEqual(overview.users, { total: 2, newRecently: 1, activeRecently: 1 })
    assert.deepEqual(overview.subscriptions, { active: 1, pastDue: 1 })
    assert.equal(overview.boats, 1)
    assert.equal(overview.contactMessagesRecently, 1)
    // Les deux messages sont à traiter, l'ancien compris (#1136).
    assert.equal(overview.contactMessagesUnhandled, 2)
    assert.deepEqual(overview.simulatorLeads, { total: 2, newRecently: 1 })
    assert.deepEqual(overview.aiTokens, { month, used: 1500, byokUsed: 80 })
  })

  test('la démo publique, recréée chaque nuit, n’est pas comptée', async ({ client, assert }) => {
    const now = DateTime.now()
    const demoOrg = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG, plan: 'pro' }).create()
    await UserFactory.merge({
      email: DEMO_EMAIL,
      organizationId: demoOrg.id,
      lastLoginAt: now,
    }).create()
    await BoatFactory.merge({ organizationId: demoOrg.id }).create()
    await SubscriptionFactory.merge({ organizationId: demoOrg.id, status: 'active' }).create()
    await AiTokenUsage.create({
      organizationId: demoOrg.id,
      month: now.toFormat('yyyy-MM'),
      tokensUsed: 500,
      byokTokensUsed: 200,
    })
    const real = await OrganizationFactory.merge({ name: 'Vraie organisation' }).create()

    const service = await app.container.make(AdminDashboardService)
    const overview = await service.overview(now)

    assert.deepEqual(overview.organizations.byPlan, { starter: 1, pro: 0, enterprise: 0 })
    assert.equal(overview.organizations.newRecently, 1)
    assert.deepEqual(overview.users, { total: 0, newRecently: 0, activeRecently: 0 })
    assert.equal(overview.boats, 0)
    assert.deepEqual(overview.subscriptions, { active: 0, pastDue: 0 })
    assert.deepEqual(overview.aiTokens, { month: now.toFormat('yyyy-MM'), used: 0, byokUsed: 0 })

    const admin = await createPlatformAdmin()
    const response = await client.get('/admin').loginAs(admin).withInertia()
    const recent = response.inertiaProps.recentOrganizations as AdminRecentOrganization[]
    assert.deepEqual(
      recent.map((org) => org.id),
      [real.id]
    )
  })

  test('le mois des tokens IA suit la date demandée', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    await AiTokenUsage.create({ organizationId: org.id, month: '2026-03', tokensUsed: 42 })
    await AiTokenUsage.create({ organizationId: org.id, month: '2026-04', tokensUsed: 7 })

    const service = await app.container.make(AdminDashboardService)
    const overview = await service.overview(DateTime.fromISO('2026-03-20T12:00:00'))

    assert.deepEqual(overview.aiTokens, { month: '2026-03', used: 42, byokUsed: 0 })
  })

  test('une base vide rend des zéros', async ({ assert }) => {
    const service = await app.container.make(AdminDashboardService)
    const overview = await service.overview()

    assert.equal(overview.organizations.total, 0)
    assert.deepEqual(overview.organizations.byPlan, { starter: 0, pro: 0, enterprise: 0 })
    assert.equal(overview.users.total, 0)
    assert.equal(overview.aiTokens.used, 0)
  })

  test('liste les cinq dernières organisations, les plus récentes d’abord', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const base = DateTime.now().minus({ days: 10 })
    for (let index = 0; index < 6; index++) {
      const org = await OrganizationFactory.merge({ name: `Org ${index}` }).create()
      await Organization.query()
        .where('id', org.id)
        .update({ created_at: base.plus({ days: index }).toSQL() })
    }

    const response = await client.get('/admin').loginAs(admin).withInertia()
    const recent = response.inertiaProps.recentOrganizations as AdminRecentOrganization[]

    assert.deepEqual(
      recent.map((org) => org.name),
      ['Org 5', 'Org 4', 'Org 3', 'Org 2', 'Org 1']
    )
    assert.equal(recent[0].plan, 'starter')
    assert.isString(recent[0].createdAt)
  })
})

test.group('Admin — messages à traiter du tableau de bord (#1136)', (group) => {
  group.each.setup(() => truncateDb())

  test('compte les messages `new`, quelle que soit leur date', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const base = {
      subject: CONTACT_SUBJECTS[0],
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.test',
      message: 'Bonjour',
      locale: 'fr',
    }
    await ContactMessage.create(base)
    const old = await ContactMessage.create(base)
    await ContactMessage.query()
      .where('id', old.id)
      .update({ created_at: DateTime.now().minus({ years: 1 }).toSQL() })
    await ContactMessage.create({ ...base, status: 'handled' })
    await ContactMessage.create({ ...base, status: 'archived' })

    const response = await client.get('/admin').loginAs(admin).withInertia()
    const overview = response.inertiaProps.overview as AdminDashboardOverview

    assert.equal(overview.contactMessagesUnhandled, 2)
    assert.equal(overview.contactMessagesRecently, 3)
  })
})
