import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import emitter from '@adonisjs/core/services/emitter'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import type Stripe from 'stripe'
import OrganizationModuleDeactivated from '#events/organization_module_deactivated'
import OrganizationPlanUpgraded from '#events/organization_plan_upgraded'
import Organization from '#models/organization'
import OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import OrganizationModule from '#models/organization_module'
import Subscription from '#models/subscription'
import type User from '#models/user'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SubscriptionFactory } from '#database/factories/subscription_factory'
import { UserFactory } from '#database/factories/user_factory'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { AdminOrganizationDetail } from '#shared/types/admin'
import type { PlanTier } from '#shared/types/plan'
import { createAdminUser } from '#tests/functional/helpers'
import {
  PRICE_IDS,
  postStripeWebhook,
  stripeCoupon,
  stripeDiscount,
  stripeEvent,
  stripeSubscription,
  stripeSubscriptionItem,
} from '#tests/support/stripe'
import {
  OFFER_END,
  stripeRequestError,
  swapStripeBackOffice,
  type FakeStripeBackOffice,
} from '#tests/support/stripe_back_office'
import { truncateDb } from '#tests/utils/db'

/**
 * Abonnement d'une organisation depuis le back-office : offre, changement de
 * plan, mois et modules offerts. Le plan n'est écrit que par la synchro Stripe,
 * et un refus ne laisse ni écriture ni trace au journal.
 */

const flash = (key: string) =>
  i18nManager.locale('en').t(`flash.admin.organizationSubscription.${key}`)

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

async function createOrg(plan: PlanTier = 'starter', attributes: Partial<Organization> = {}) {
  const org = await OrganizationFactory.merge({ plan, ...attributes }).create()
  const owner = await UserFactory.merge({ organizationId: org.id }).create()
  await OrganizationMembership.create({
    userId: owner.id,
    organizationId: org.id,
    role: 'admin',
  })
  return { org, owner }
}

interface SubscribedOptions {
  plan?: 'pro' | 'enterprise'
  interval?: 'month' | 'year'
  items?: Stripe.SubscriptionItem[]
  discounts?: Stripe.Discount[]
  attributes?: Partial<Subscription>
}

/** Organisation abonnée : ligne en base et abonnement correspondant chez le faux Stripe. */
async function createSubscribedOrg(stripe: FakeStripeBackOffice, options: SubscribedOptions = {}) {
  const plan = options.plan ?? 'pro'
  const { org, owner } = await createOrg(plan, { stripeCustomerId: 'cus_live' })
  await SubscriptionFactory.merge({
    organizationId: org.id,
    stripeSubscriptionId: 'sub_live',
    planTier: plan,
    status: 'active',
    billingInterval: options.interval ?? 'month',
    ...options.attributes,
  }).create()
  const priceId = plan === 'pro' ? PRICE_IDS.proMonth : PRICE_IDS.enterpriseMonth
  stripe.subscriptions.set(
    'sub_live',
    stripeSubscription({
      id: 'sub_live',
      customer: 'cus_live',
      items: options.items ?? [stripeSubscriptionItem(priceId, { id: 'si_tier' })],
      discounts: options.discounts ?? [],
    })
  )
  return { org, owner }
}

interface JournalRow {
  action: string
  organization_id: number
  metadata: Record<string, unknown>
}

const journal = (): Promise<JournalRow[]> =>
  db
    .from('platform_admin_actions')
    .select('action', 'organization_id', 'metadata')
    .orderBy('id', 'asc')

async function planOf(id: number): Promise<PlanTier> {
  const organization = await Organization.findOrFail(id)
  return organization.plan
}
const subscriptionOf = (id: number) => Subscription.findBy('organizationId', id)
async function modulesOf(id: number) {
  const rows = await OrganizationModule.query().where('organizationId', id).orderBy('module')
  return rows.map(({ module, source, quantity }) => ({ module, source, quantity }))
}

const send = (
  client: ApiClient,
  admin: User,
  method: 'post' | 'put',
  organizationId: number,
  path: string,
  body: Record<string, unknown>
) =>
  client[method](`/admin/organizations/${organizationId}/${path}`)
    .header('Accept-Language', 'en')
    .header('referer', `/admin/organizations/${organizationId}`)
    .json(body)
    .loginAs(admin)
    .redirects(0)

const ROUTES = [
  { method: 'post', path: 'subscription', body: { planTier: 'pro', duration: '3' } },
  { method: 'put', path: 'subscription/plan', body: { planTier: 'enterprise' } },
  { method: 'post', path: 'subscription/free-period', body: { duration: '3' } },
  { method: 'put', path: 'granted-module', body: { module: 'charter', quantity: 1 } },
] as const

test.group('Admin — abonnement d’une organisation : garde-fous communs', (group) => {
  let stripe: FakeStripeBackOffice
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    stripe = swapStripeBackOffice()
    return () => stripe.restore()
  })

  for (const route of ROUTES) {
    test(`${route.method} ${route.path} : 404 pour un anonyme et un admin d’organisation`, async ({
      client,
      assert,
    }) => {
      const { org } = await createSubscribedOrg(stripe)
      const orgAdmin = await createAdminUser('enterprise')
      const url = `/admin/organizations/${org.id}/${route.path}`

      const anonymous = await client[route.method](url).json(route.body).redirects(0)
      anonymous.assertStatus(404)
      const asOrgAdmin = await client[route.method](url)
        .json(route.body)
        .loginAs(orgAdmin)
        .redirects(0)
      asOrgAdmin.assertStatus(404)

      assert.lengthOf(stripe.updated, 0)
      assert.lengthOf(await journal(), 0)
      assert.lengthOf(await modulesOf(org.id), 0)
    })

    test(`${route.method} ${route.path} : refus sur la démo et une suppression programmée`, async ({
      client,
      assert,
    }) => {
      const admin = await createPlatformAdmin()
      const { org: demo } = await createOrg('pro', { slug: DEMO_ORG_SLUG })
      const { org: leaving } = await createOrg('pro', { deletionRequestedAt: DateTime.now() })

      for (const org of [demo, leaving]) {
        const response = await send(client, admin, route.method, org.id, route.path, route.body)
        response.assertStatus(302)
        assert.isString(response.flashMessage('error'))
      }
      assert.lengthOf(stripe.customers, 0)
      assert.lengthOf(await journal(), 0)
    })
  }
})

test.group('Admin — offrir un abonnement', (group) => {
  let stripe: FakeStripeBackOffice
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    stripe = swapStripeBackOffice()
    return () => stripe.restore()
  })

  test('trois mois de Pro : abonnement Stripe remisé, plan actif, journal', async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const admin = await createPlatformAdmin()
    const { org, owner } = await createOrg()

    const response = await send(client, admin, 'post', org.id, 'subscription', {
      planTier: 'pro',
      duration: '3',
    })

    response.assertStatus(302)
    response.assertFlashMessage('success', flash('offered'))
    assert.equal(stripe.customers[0].email, owner.email)
    assert.deepInclude(stripe.coupons[0], {
      id: 'fleetai-offer-3m',
      percent_off: 100,
      duration: 'repeating',
      duration_in_months: 3,
    })
    const { params } = stripe.created[0]
    assert.deepEqual(params.items, [{ price: PRICE_IDS.proMonth, quantity: 1 }])
    assert.deepEqual(params.discounts, [{ coupon: 'fleetai-offer-3m' }])

    assert.equal(await planOf(org.id), 'pro')
    const subscription = await subscriptionOf(org.id)
    assert.equal(subscription!.stripeSubscriptionId, 'sub_offer_1')
    assert.equal(subscription!.status, 'active')
    assert.isFalse(subscription!.hasPaymentMethod)
    assert.equal(subscription!.discountEnd!.toSeconds(), OFFER_END)
    events.assertEmitted(OrganizationPlanUpgraded)

    const [entry] = await journal()
    assert.equal(entry.action, 'organizationSubscriptionOffered')
    assert.equal(entry.organization_id, org.id)
    assert.deepInclude(entry.metadata, { before: 'starter', after: 'pro', offeredMonths: 3 })
    assert.isString(entry.metadata.expiresAt)

    const page = await client
      .get(`/admin/organizations/${org.id}`)
      .header('x-inertia', 'true')
      .loginAs(admin)
      .withInertia()
    const { organization } = page.inertiaProps as { organization: AdminOrganizationDetail }
    assert.equal(
      DateTime.fromISO(organization.subscription!.offered!.endsAt!).toSeconds(),
      OFFER_END
    )
    assert.isFalse(organization.subscription!.hasPaymentMethod)

    // Résilié : la remise reste en base, l'offre n'est plus affichée.
    await subscription!.merge({ status: 'canceled' }).save()
    const ended = await client
      .get(`/admin/organizations/${org.id}`)
      .header('x-inertia', 'true')
      .loginAs(admin)
      .withInertia()
    const endedProps = ended.inertiaProps as { organization: AdminOrganizationDetail }
    assert.isNull(endedProps.organization.subscription!.offered)
  })

  test('Entreprise sans limite, à une organisation dont le responsable n’est qu’invité', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const org = await OrganizationFactory.merge({ plan: 'starter' }).create()
    await OrganizationInvitation.create({
      organizationId: org.id,
      email: 'futur@client.test',
      role: 'admin',
      token: 'x'.repeat(64),
      status: 'pending',
      expiresAt: DateTime.now().plus({ days: 7 }),
    })

    await send(client, admin, 'post', org.id, 'subscription', {
      planTier: 'enterprise',
      duration: 'forever',
    })

    assert.equal(stripe.customers[0].email, 'futur@client.test')
    assert.equal(stripe.coupons[0].duration, 'forever')
    assert.equal(await planOf(org.id), 'enterprise')
    const [entry] = await journal()
    assert.isNull(entry.metadata.offeredMonths)
    assert.notProperty(entry.metadata, 'expiresAt')
  })

  test('après un abonnement résilié, une nouvelle offre a sa propre clé d’idempotence', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createOrg('starter', { stripeCustomerId: 'cus_back' })
    await SubscriptionFactory.merge({
      organizationId: org.id,
      stripeSubscriptionId: 'sub_old',
      status: 'canceled',
    }).create()

    await send(client, admin, 'post', org.id, 'subscription', { planTier: 'pro', duration: '1' })

    assert.lengthOf(stripe.customers, 0)
    assert.equal(stripe.created[0].params.customer, 'cus_back')
    assert.include(stripe.created[0].idempotencyKey!, 'sub_old')
    const subscription = await subscriptionOf(org.id)
    assert.equal(subscription!.stripeSubscriptionId, 'sub_offer_1')
  })

  test('double clic : un seul abonnement est créé', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createOrg()
    const offer = () =>
      send(client, admin, 'post', org.id, 'subscription', { planTier: 'pro', duration: '3' })

    await Promise.all([offer(), offer()])

    assert.lengthOf(stripe.customers, 1)
    assert.lengthOf(stripe.created, 1)
    assert.lengthOf(await journal(), 1)
  })

  test('refus : abonnement en cours, non réglé, sans adresse, durée absente', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const body = { planTier: 'pro', duration: '3' }
    const { org: live } = await createSubscribedOrg(stripe)
    const { org: unsettled } = await createOrg()
    await SubscriptionFactory.merge({ organizationId: unsettled.id, status: 'unpaid' }).create()
    const empty = await OrganizationFactory.merge({ plan: 'starter' }).create()
    const { org: valid } = await createOrg()

    const onLive = await send(client, admin, 'post', live.id, 'subscription', body)
    onLive.assertFlashMessage('error', flash('alreadySubscribed'))
    const onUnsettled = await send(client, admin, 'post', unsettled.id, 'subscription', body)
    onUnsettled.assertFlashMessage('error', flash('unsettled'))
    const onEmpty = await send(client, admin, 'post', empty.id, 'subscription', body)
    onEmpty.assertFlashMessage('error', flash('noContact'))
    for (const duration of ['', '0', '25', undefined]) {
      await send(client, admin, 'post', valid.id, 'subscription', { planTier: 'pro', duration })
    }

    assert.lengthOf(stripe.created, 0)
    assert.lengthOf(await journal(), 0)
    assert.equal(await planOf(valid.id), 'starter')
  })

  test('échec de Stripe : message, plan inchangé, rien au journal', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createOrg()
    stripe.failWith = stripeRequestError()

    const response = await send(client, admin, 'post', org.id, 'subscription', {
      planTier: 'pro',
      duration: '3',
    })

    response.assertFlashMessage('error', flash('stripeFailed'))
    assert.equal(await planOf(org.id), 'starter')
    assert.isNull(await subscriptionOf(org.id))
    assert.lengthOf(await journal(), 0)
  })

  test('Stripe non configuré : message dédié', async ({ client, assert }) => {
    stripe.restore()
    const admin = await createPlatformAdmin()
    const { org } = await createOrg()

    const response = await send(client, admin, 'post', org.id, 'subscription', {
      planTier: 'pro',
      duration: '3',
    })

    response.assertFlashMessage('error', flash('stripeNotConfigured'))
    assert.lengthOf(await journal(), 0)
  })
})

test.group('Admin — changer de plan et offrir des mois', (group) => {
  let stripe: FakeStripeBackOffice
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    stripe = swapStripeBackOffice()
    return () => stripe.restore()
  })

  test('Pro → Entreprise : sans prorata, les modules inclus sortent de l’abonnement', async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const admin = await createPlatformAdmin()
    const { org } = await createSubscribedOrg(stripe, {
      // L'item de module en premier : l'item de plan n'est pas forcément à l'index 0.
      items: [
        stripeSubscriptionItem(PRICE_IDS.charterMonth, { id: 'si_charter' }),
        stripeSubscriptionItem(PRICE_IDS.proMonth, { id: 'si_tier' }),
        stripeSubscriptionItem(PRICE_IDS.extraBoatsMonth, { id: 'si_boats', quantity: 3 }),
      ],
    })
    await OrganizationModule.create({
      organizationId: org.id,
      module: 'charter',
      source: 'subscription',
      stripeSubscriptionItemId: 'si_charter',
      quantity: 1,
    })

    const response = await send(client, admin, 'put', org.id, 'subscription/plan', {
      planTier: 'enterprise',
    })

    response.assertFlashMessage('success', flash('planChanged'))
    const [{ params }] = stripe.updated
    assert.equal(params.proration_behavior, 'none')
    assert.deepEqual(params.items, [
      { id: 'si_tier', price: PRICE_IDS.enterpriseMonth },
      { id: 'si_charter', deleted: true },
      { id: 'si_boats', deleted: true },
    ])
    assert.equal(await planOf(org.id), 'enterprise')
    assert.lengthOf(await modulesOf(org.id), 0)
    events.assertEmitted(OrganizationPlanUpgraded)
    events.assertNotEmitted(OrganizationModuleDeactivated)
    const [entry] = await journal()
    assert.equal(entry.action, 'organizationPlanChanged')
    assert.deepEqual(entry.metadata, { before: 'pro', after: 'enterprise' })
  })

  test('le webhook du même changement ne réannonce pas le plan', async ({
    client,
    assert,
    cleanup,
  }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createSubscribedOrg(stripe)
    await send(client, admin, 'put', org.id, 'subscription/plan', { planTier: 'enterprise' })
    const events = emitter.fake()
    cleanup(() => emitter.restore())

    const webhook = await postStripeWebhook(
      client,
      stripeEvent('customer.subscription.updated', stripe.subscriptions.get('sub_live')!)
    )

    webhook.assertStatus(200)
    events.assertNotEmitted(OrganizationPlanUpgraded)
    assert.equal(await planOf(org.id), 'enterprise')
  })

  test('Entreprise → Pro : une offre en cours est conservée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createSubscribedOrg(stripe, {
      plan: 'enterprise',
      discounts: [stripeDiscount({ coupon: stripeCoupon({ percentOff: 100 }) })],
    })

    await send(client, admin, 'put', org.id, 'subscription/plan', { planTier: 'pro' })

    assert.equal(await planOf(org.id), 'pro')
    assert.notProperty(stripe.updated[0].params, 'discounts')
    const subscription = await subscriptionOf(org.id)
    assert.equal(Number(subscription!.discountPercentOff), 100)
  })

  test('refus du changement : sans abonnement, même plan', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { org: free } = await createOrg()
    const { org: pro } = await createSubscribedOrg(stripe)

    const onFree = await send(client, admin, 'put', free.id, 'subscription/plan', {
      planTier: 'pro',
    })
    onFree.assertFlashMessage('error', flash('noSubscription'))
    const onSame = await send(client, admin, 'put', pro.id, 'subscription/plan', {
      planTier: 'pro',
    })
    onSame.assertFlashMessage('error', flash('samePlan'))
    assert.lengthOf(stripe.updated, 0)
    assert.lengthOf(await journal(), 0)
  })

  test('mois offerts : en tête des remises, celle du client est gardée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createSubscribedOrg(stripe, {
      discounts: [
        stripeDiscount({ id: 'di_offer', coupon: stripeCoupon({ percentOff: 100 }) }),
        stripeDiscount({ id: 'di_client', coupon: stripeCoupon({ percentOff: 20 }) }),
      ],
    })

    const response = await send(client, admin, 'post', org.id, 'subscription/free-period', {
      duration: '2',
    })

    response.assertFlashMessage('success', flash('freePeriodGranted'))
    assert.deepEqual(stripe.updated[0].params.discounts, [
      { coupon: 'fleetai-offer-2m' },
      { discount: 'di_client' },
    ])
    const subscription = await subscriptionOf(org.id)
    assert.equal(Number(subscription!.discountPercentOff), 100)
    assert.equal(subscription!.discountEnd!.toSeconds(), OFFER_END)
    assert.equal(await planOf(org.id), 'pro')
    const [entry] = await journal()
    assert.equal(entry.action, 'organizationFreePeriodGranted')
    assert.equal(entry.metadata.offeredMonths, 2)
  })

  test('la même durée offerte deux fois réutilise le coupon Stripe', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createSubscribedOrg(stripe)

    for (let index = 0; index < 2; index++) {
      const response = await send(client, admin, 'post', org.id, 'subscription/free-period', {
        duration: '2',
      })
      response.assertFlashMessage('success', flash('freePeriodGranted'))
    }

    assert.lengthOf(stripe.coupons, 1)
    assert.lengthOf(stripe.updated[1].params.discounts as unknown[], 1)
  })

  const REFUSALS: Array<{ key: string; options: SubscribedOptions }> = [
    { key: 'pastDue', options: { attributes: { status: 'past_due' } } },
    { key: 'canceling', options: { attributes: { cancelAtPeriodEnd: true } } },
    { key: 'annualBilling', options: { interval: 'year' } },
  ]
  for (const { key, options } of REFUSALS) {
    test(`mois offerts refusés : ${key}`, async ({ client, assert }) => {
      const admin = await createPlatformAdmin()
      const { org } = await createSubscribedOrg(stripe, options)

      const response = await send(client, admin, 'post', org.id, 'subscription/free-period', {
        duration: '3',
      })

      response.assertFlashMessage('error', flash(key))
      assert.lengthOf(stripe.updated, 0)
      assert.lengthOf(await journal(), 0)
    })
  }

  test('facturation annuelle : une offre sans limite est admise', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createSubscribedOrg(stripe, { interval: 'year' })

    const response = await send(client, admin, 'post', org.id, 'subscription/free-period', {
      duration: 'forever',
    })

    response.assertFlashMessage('success', flash('freePeriodGranted'))
    assert.deepEqual(stripe.updated[0].params.discounts, [{ coupon: 'fleetai-offer-forever' }])
  })
})

test.group('Admin — modules offerts', (group) => {
  group.each.setup(() => truncateDb())

  test('offrir puis retirer un module : journal et prévenance au retrait', async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const admin = await createPlatformAdmin()
    const { org } = await createOrg('pro')
    const set = (quantity: number) =>
      send(client, admin, 'put', org.id, 'granted-module', { module: 'charter', quantity })

    const granted = await set(1)
    granted.assertFlashMessage('success', flash('moduleGranted'))
    assert.deepEqual(await modulesOf(org.id), [
      { module: 'charter', source: 'granted', quantity: 1 },
    ])
    events.assertNotEmitted(OrganizationModuleDeactivated)
    const again = await set(1)
    again.assertFlashMessage('error', flash('moduleUnchanged'))

    const revoked = await set(0)
    revoked.assertFlashMessage('success', flash('moduleRevoked'))
    assert.lengthOf(await modulesOf(org.id), 0)
    events.assertEmitted(OrganizationModuleDeactivated)

    const entries = await journal()
    assert.deepEqual(
      entries.map(({ action, metadata }) => ({ action, metadata })),
      [
        {
          action: 'organizationModuleGranted',
          metadata: { before: 0, after: 1, module: 'charter' },
        },
        {
          action: 'organizationModuleRevoked',
          metadata: { before: 1, after: 0, module: 'charter' },
        },
      ]
    )
  })

  test('bateaux supplémentaires : la quantité se remplace, puis se retire', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const { org } = await createOrg('pro')

    for (const quantity of [3, 5]) {
      await send(client, admin, 'put', org.id, 'granted-module', {
        module: 'extra_boats',
        quantity,
      })
    }
    assert.deepEqual(await modulesOf(org.id), [
      { module: 'extra_boats', source: 'granted', quantity: 5 },
    ])

    await send(client, admin, 'put', org.id, 'granted-module', {
      module: 'extra_boats',
      quantity: 0,
    })
    assert.lengthOf(await modulesOf(org.id), 0)
  })

  test('refus : hors plan Pro, module déjà souscrit', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const { org: starter } = await createOrg('starter')
    const { org: pro } = await createOrg('pro')
    await OrganizationModule.create({
      organizationId: pro.id,
      module: 'extra_boats',
      source: 'subscription',
      stripeSubscriptionItemId: 'si_boats',
      quantity: 2,
    })

    const onStarter = await send(client, admin, 'put', starter.id, 'granted-module', {
      module: 'charter',
      quantity: 1,
    })
    onStarter.assertFlashMessage('error', flash('moduleRequiresPro'))
    for (const quantity of [0, 4]) {
      const onSubscribed = await send(client, admin, 'put', pro.id, 'granted-module', {
        module: 'extra_boats',
        quantity,
      })
      onSubscribed.assertFlashMessage('error', flash('moduleSubscribed'))
    }

    assert.deepEqual(await modulesOf(pro.id), [
      { module: 'extra_boats', source: 'subscription', quantity: 2 },
    ])
    assert.lengthOf(await journal(), 0)
  })
})
