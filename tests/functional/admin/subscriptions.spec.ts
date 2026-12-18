import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import OrganizationModule from '#models/organization_module'
import ProcessedStripeEvent from '#models/processed_stripe_event'
import type Organization from '#models/organization'
import type User from '#models/user'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SubscriptionFactory } from '#database/factories/subscription_factory'
import { UserFactory } from '#database/factories/user_factory'
import { ADMIN_SUBSCRIPTIONS_PER_PAGE } from '#shared/constants/admin'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import type {
  AdminStripeWebhookHealth,
  AdminSubscriptionFilters,
  AdminSubscriptionsOverview,
  AdminSubscriptionsPaginated,
  AdminSubscriptionsWatchlists,
} from '#shared/types/admin'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Écran Abonnements du back-office plateforme (#1155) : lecture seule,
 * réservé aux comptes `is_platform_admin` (404 pour tout autre), démo exclue.
 * Les prix de `.env.test` font le barème : `price_test_pro_month`, etc.
 */

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

async function org(name: string, stripeCustomerId: string | null = null): Promise<Organization> {
  return OrganizationFactory.merge({ name, plan: 'pro', stripeCustomerId }).create()
}

const PRO_MONTH = 'price_test_pro_month'
const PRO_YEAR = 'price_test_pro_year'
const ENT_MONTH = 'price_test_ent_month'

test.group('Admin — abonnements : accès (#1155)', (group) => {
  group.each.setup(() => truncateDb())

  test('404 pour un anonyme, sans redirection vers /login', async ({ client }) => {
    const response = await client.get('/admin/subscriptions').redirects(0)
    response.assertStatus(404)
  })

  test('404 pour un admin d’organisation', async ({ client }) => {
    const orgAdmin = await createAdminUser('enterprise')
    const response = await client.get('/admin/subscriptions').loginAs(orgAdmin).redirects(0)
    response.assertStatus(404)
  })

  test('un admin plateforme voit l’écran, filtres par défaut', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get('/admin/subscriptions').loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/subscriptions/index')
    assert.deepEqual(response.inertiaProps.filters as AdminSubscriptionFilters, {
      q: '',
      status: '',
      plan: '',
      interval: '',
      flag: '',
      page: 1,
    })
  })

  test('des filtres inconnus retombent sur leur défaut', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client
      .get('/admin/subscriptions?status=nope&plan=starter&interval=week&flag=x&page=-3')
      .loginAs(admin)
      .withInertia()

    const filters = response.inertiaProps.filters as AdminSubscriptionFilters
    assert.deepEqual(filters, { q: '', status: '', plan: '', interval: '', flag: '', page: 1 })
  })
})

test.group('Admin — abonnements : indicateurs et MRR (#1155)', (group) => {
  group.each.setup(() => truncateDb())

  test('compte les statuts, répartit plan et périodicité, estime le MRR', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    // Pro mensuel + module Location + 2 bateaux : 20 + 15 + 2 × 4 = 43 €.
    const a = await org('Alpha')
    await SubscriptionFactory.merge({
      organizationId: a.id,
      planTier: 'pro',
      billingInterval: 'month',
      status: 'active',
      stripePriceId: PRO_MONTH,
    }).create()
    await OrganizationModule.createMany([
      { organizationId: a.id, module: 'charter', source: 'subscription', quantity: 1 },
      { organizationId: a.id, module: 'extra_boats', source: 'subscription', quantity: 2 },
    ])
    // Pro annuel en retard, module offert ignoré : 192 / 12 = 16 €.
    const b = await org('Bravo')
    await SubscriptionFactory.merge({
      organizationId: b.id,
      planTier: 'pro',
      billingInterval: 'year',
      status: 'past_due',
      stripePriceId: PRO_YEAR,
    }).create()
    await OrganizationModule.create({
      organizationId: b.id,
      module: 'crm_invoicing',
      source: 'granted',
      quantity: 1,
    })
    // Entreprise mensuel, -50 %, résiliation programmée : 49,50 €.
    const c = await org('Charlie')
    await SubscriptionFactory.merge({
      organizationId: c.id,
      planTier: 'enterprise',
      billingInterval: 'month',
      status: 'active',
      stripePriceId: ENT_MONTH,
      discountPercentOff: 50,
      discountDuration: 'forever',
      cancelAtPeriodEnd: true,
    }).create()
    // Essai : compté dans les statuts, pas dans le MRR.
    const d = await org('Delta')
    await SubscriptionFactory.merge({
      organizationId: d.id,
      planTier: 'pro',
      billingInterval: 'month',
      status: 'trialing',
      stripePriceId: PRO_MONTH,
    }).create()
    // Prix hors barème : compté à part.
    const e = await org('Echo')
    await SubscriptionFactory.merge({
      organizationId: e.id,
      planTier: 'pro',
      billingInterval: 'month',
      status: 'active',
      stripePriceId: 'price_legacy_negotiated',
    }).create()
    // Annulé : hors répartition plan/périodicité.
    const f = await org('Foxtrot')
    await SubscriptionFactory.merge({
      organizationId: f.id,
      planTier: 'starter',
      billingInterval: 'month',
      status: 'canceled',
      stripePriceId: PRO_MONTH,
    }).create()
    // Démo : exclue de tout.
    const demo = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()
    await SubscriptionFactory.merge({
      organizationId: demo.id,
      planTier: 'enterprise',
      billingInterval: 'month',
      status: 'active',
      stripePriceId: ENT_MONTH,
    }).create()

    const response = await client.get('/admin/subscriptions').loginAs(admin).withInertia()
    const overview = response.inertiaProps.overview as AdminSubscriptionsOverview

    assert.equal(overview.byStatus.active, 3)
    assert.equal(overview.byStatus.past_due, 1)
    assert.equal(overview.byStatus.trialing, 1)
    assert.equal(overview.byStatus.canceled, 1)
    assert.deepEqual(overview.byPlan, { pro: 4, enterprise: 1 })
    assert.deepEqual(overview.byInterval, { month: 4, year: 1 })
    assert.deepEqual(overview.mrr, {
      estimatedCents: 4300 + 1600 + 4950,
      countedSubscriptions: 3,
      offCatalogCount: 1,
    })
    assert.deepEqual(overview.cancelScheduled, { count: 1, estimatedCents: 4950 })

    const list = response.inertiaProps.subscriptions as AdminSubscriptionsPaginated
    assert.equal(list.meta.total, 6)
    const echo = list.data.find((row) => row.organizationName === 'Echo')!
    assert.isTrue(echo.offCatalog)
    assert.isFalse(list.data.find((row) => row.organizationName === 'Alpha')!.offCatalog)
  })
})

test.group('Admin — abonnements : liste et filtres (#1155)', (group) => {
  group.each.setup(() => truncateDb())

  async function seed() {
    const now = DateTime.now()
    const free = await org('Offerte', 'cus_free')
    await SubscriptionFactory.merge({
      organizationId: free.id,
      status: 'active',
      planTier: 'pro',
      billingInterval: 'month',
      stripePriceId: PRO_MONTH,
      stripeSubscriptionId: 'sub_free',
      discountPercentOff: 100,
      discountDuration: 'repeating',
      discountEnd: now.plus({ days: 5 }),
      hasPaymentMethod: false,
      currentPeriodEnd: now.plus({ days: 20 }),
    }).create()
    const paying = await org('Payante')
    await SubscriptionFactory.merge({
      organizationId: paying.id,
      status: 'active',
      planTier: 'enterprise',
      billingInterval: 'year',
      stripePriceId: 'price_test_ent_year',
      hasPaymentMethod: true,
      cancelAtPeriodEnd: true,
      currentPeriodEnd: now.plus({ days: 2 }),
    }).create()
    const late = await org('En retard')
    await SubscriptionFactory.merge({
      organizationId: late.id,
      status: 'past_due',
      planTier: 'pro',
      billingInterval: 'month',
      stripePriceId: PRO_MONTH,
      hasPaymentMethod: true,
      currentPeriodEnd: now.plus({ days: 10 }),
    }).create()
  }

  async function list(client: ApiClient, admin: User, qs: string) {
    const response = await client.get(`/admin/subscriptions${qs}`).loginAs(admin).withInertia()
    response.assertStatus(200)
    const subscriptions = response.inertiaProps.subscriptions as AdminSubscriptionsPaginated
    return subscriptions.data.map((row) => row.organizationName)
  }

  test('triée par fin de période, avec la période offerte et les liens Stripe', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await seed()
    const response = await client.get('/admin/subscriptions').loginAs(admin).withInertia()
    const rows = (response.inertiaProps.subscriptions as AdminSubscriptionsPaginated).data

    assert.deepEqual(
      rows.map((row) => row.organizationName),
      ['Payante', 'En retard', 'Offerte']
    )
    const free = rows[2]
    assert.isNotNull(free.freePeriodEndsAt)
    assert.isFalse(free.freePeriodReminded)
    assert.equal(free.discount?.percentOff, 100)
    // Clé Stripe vide en test : le lien ouvre l'environnement de test.
    assert.equal(
      free.stripeSubscriptionUrl,
      'https://dashboard.stripe.com/test/subscriptions/sub_free'
    )
    assert.equal(free.stripeCustomerUrl, 'https://dashboard.stripe.com/test/customers/cus_free')
    assert.isNull(rows[0].stripeCustomerUrl)
  })

  test('chaque filtre', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await seed()

    assert.deepEqual(await list(client, admin, '?status=past_due'), ['En retard'])
    assert.deepEqual(await list(client, admin, '?plan=enterprise'), ['Payante'])
    assert.deepEqual(await list(client, admin, '?interval=year'), ['Payante'])
    assert.deepEqual(await list(client, admin, '?flag=free_period'), ['Offerte'])
    assert.deepEqual(await list(client, admin, '?flag=no_payment_method'), ['Offerte'])
    assert.deepEqual(await list(client, admin, '?flag=cancel_scheduled'), ['Payante'])
    assert.deepEqual(await list(client, admin, '?q=retard'), ['En retard'])
    assert.deepEqual(await list(client, admin, '?q=zzz'), [])
  })

  test('pagine', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    for (let i = 0; i <= ADMIN_SUBSCRIPTIONS_PER_PAGE; i++) {
      const o = await org(`Org ${i}`)
      await SubscriptionFactory.merge({ organizationId: o.id }).create()
    }
    const response = await client.get('/admin/subscriptions?page=2').loginAs(admin).withInertia()
    const page = response.inertiaProps.subscriptions as AdminSubscriptionsPaginated
    assert.equal(page.meta.total, ADMIN_SUBSCRIPTIONS_PER_PAGE + 1)
    assert.equal(page.meta.currentPage, 2)
    assert.lengthOf(page.data, 1)
  })
})

test.group('Admin — abonnements : listes de vigilance (#1155)', (group) => {
  group.each.setup(() => truncateDb())

  test('périodes offertes à 14 jours, impayés, incomplets', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const now = DateTime.now()
    const freePeriod = (name: string, days: number, remindedFor: DateTime | null) =>
      org(name).then((o) => {
        const end = now.plus({ days })
        return SubscriptionFactory.merge({
          organizationId: o.id,
          status: 'active',
          stripePriceId: PRO_MONTH,
          discountPercentOff: 100,
          discountDuration: 'repeating',
          discountEnd: end,
          hasPaymentMethod: false,
          freePeriodRemindedFor: remindedFor === null ? null : end,
        }).create()
      })
    await freePeriod('Bientôt', 3, now)
    await freePeriod('Dans dix jours', 10, null)
    await freePeriod('Plus tard', 30, null)
    // Remise à 100 % `forever` : pas une période offerte.
    const forever = await org('Pour toujours')
    await SubscriptionFactory.merge({
      organizationId: forever.id,
      status: 'active',
      discountPercentOff: 100,
      discountDuration: 'forever',
    }).create()

    const late = await org('Impayée')
    await SubscriptionFactory.merge({ organizationId: late.id, status: 'past_due' }).create()
    const pending = await org('Checkout abandonné')
    await SubscriptionFactory.merge({ organizationId: pending.id, status: 'incomplete' }).create()

    const response = await client.get('/admin/subscriptions').loginAs(admin).withInertia()
    const watchlists = response.inertiaProps.watchlists as AdminSubscriptionsWatchlists

    assert.deepEqual(
      watchlists.freePeriodsEnding.map((row) => row.organizationName),
      ['Bientôt', 'Dans dix jours']
    )
    assert.isTrue(watchlists.freePeriodsEnding[0].freePeriodReminded)
    assert.isFalse(watchlists.freePeriodsEnding[1].freePeriodReminded)
    assert.deepEqual(
      watchlists.pastDue.map((row) => row.organizationName),
      ['Impayée']
    )
    assert.deepEqual(
      watchlists.incomplete.map((row) => row.organizationName),
      ['Checkout abandonné']
    )
  })
})

test.group('Admin — abonnements : webhook Stripe (#1155)', (group) => {
  group.each.setup(() => truncateDb())

  async function webhook(client: ApiClient, admin: User): Promise<AdminStripeWebhookHealth> {
    const response = await client.get('/admin/subscriptions').loginAs(admin).withInertia()
    return response.inertiaProps.webhook as AdminStripeWebhookHealth
  }

  test('aucun événement : averti', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const health = await webhook(client, admin)
    assert.isNull(health.lastEventAt)
    assert.isTrue(health.stale)
    assert.deepEqual(health.eventsByType, [])
  })

  test('événement récent : à jour, compte par type sur 7 jours', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const now = DateTime.now()
    await ProcessedStripeEvent.createMany([
      { stripeEventId: 'evt_1', type: 'invoice.paid', processedAt: now.minus({ hours: 1 }) },
      { stripeEventId: 'evt_2', type: 'invoice.paid', processedAt: now.minus({ days: 2 }) },
      {
        stripeEventId: 'evt_3',
        type: 'customer.subscription.updated',
        processedAt: now.minus({ days: 3 }),
      },
      { stripeEventId: 'evt_4', type: 'invoice.paid', processedAt: now.minus({ days: 9 }) },
    ])

    const health = await webhook(client, admin)
    assert.isFalse(health.stale)
    assert.isNotNull(health.lastEventAt)
    assert.deepEqual(health.eventsByType, [
      { type: 'invoice.paid', count: 2 },
      { type: 'customer.subscription.updated', count: 1 },
    ])
  })

  test('muet depuis plus de 48 h : averti', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    await ProcessedStripeEvent.create({
      stripeEventId: 'evt_old',
      type: 'invoice.paid',
      processedAt: DateTime.now().minus({ hours: 50 }),
    })
    const health = await webhook(client, admin)
    assert.isTrue(health.stale)
  })
})
