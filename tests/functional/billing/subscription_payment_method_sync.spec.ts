import { test } from '@japa/runner'
import emitter from '@adonisjs/core/services/emitter'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import Subscription from '#models/subscription'
import { createOrgWithStripeCustomer, seedActiveSubscription } from '#tests/functional/helpers'
import { swapStripeService } from '#tests/support/fakes'
import {
  PRICE_IDS,
  postStripeWebhook,
  stripeCheckoutSession,
  stripeCoupon,
  stripeCustomer,
  stripeDiscount,
  stripeEvent,
  stripeSubscription,
} from '#tests/support/stripe'

/**
 * État « carte enregistrée » de l'abonnement (#1144).
 *
 * La synchro lit d'abord le moyen de paiement par défaut de l'abonnement, puis
 * celui du client — un appel Stripe fait seulement quand l'abonnement porte
 * une remise. `customer.updated`, l'événement qu'émet le portail client quand
 * une carte devient le moyen par défaut, recale l'état sans attendre un
 * changement d'abonnement.
 */
const CUSTOMER = 'cus_payment_method'
const FREE_END = Math.floor(Date.UTC(2031, 2, 12) / 1000)

function freeDiscount() {
  return stripeDiscount({
    coupon: stripeCoupon({
      id: 'coupon_free',
      percentOff: 100,
      duration: 'repeating',
      durationInMonths: 3,
    }),
    promotionCode: null,
    end: FREE_END,
  })
}

function freeSubscription(defaultPaymentMethod?: string | null) {
  return stripeSubscription({
    id: 'sub_free',
    customer: CUSTOMER,
    priceId: PRICE_IDS.proMonth,
    discounts: [freeDiscount()],
    defaultPaymentMethod,
  })
}

async function storedHasPaymentMethod(organizationId: number): Promise<boolean> {
  const sub = await Subscription.query().where('organizationId', organizationId).firstOrFail()
  return sub.hasPaymentMethod
}

test.group('Stripe webhook — payment method state (functional)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    emitter.fake()
    return () => emitter.restore()
  })

  test('a free period checkout without card stores hasPaymentMethod = false', async ({
    client,
    assert,
    cleanup,
  }) => {
    const org = await createOrgWithStripeCustomer({ customerId: CUSTOMER })
    const stripe = swapStripeService({ subscription: freeSubscription(null) })
    cleanup(() => stripe.restore())

    const response = await postStripeWebhook(
      client,
      stripeEvent(
        'checkout.session.completed',
        stripeCheckoutSession({ customer: CUSTOMER, subscription: 'sub_free' })
      )
    )

    response.assertStatus(200)
    assert.deepEqual(stripe.customerPaymentMethodLookups, [CUSTOMER])
    assert.isFalse(await storedHasPaymentMethod(org.id))
  })

  test('a customer default payment method counts when the subscription has none', async ({
    client,
    assert,
    cleanup,
  }) => {
    const org = await createOrgWithStripeCustomer({ customerId: CUSTOMER })
    const stripe = swapStripeService({
      subscription: freeSubscription(null),
      customerHasPaymentMethod: true,
    })
    cleanup(() => stripe.restore())

    await postStripeWebhook(
      client,
      stripeEvent('customer.subscription.updated', freeSubscription(null))
    ).then((r) => r.assertStatus(200))

    assert.isTrue(await storedHasPaymentMethod(org.id))
  })

  test('a subscription default payment method is enough, no customer lookup', async ({
    client,
    assert,
    cleanup,
  }) => {
    const org = await createOrgWithStripeCustomer({ customerId: CUSTOMER })
    const stripe = swapStripeService({ subscription: freeSubscription('pm_card') })
    cleanup(() => stripe.restore())

    await postStripeWebhook(
      client,
      stripeEvent('customer.subscription.updated', freeSubscription('pm_card'))
    ).then((r) => r.assertStatus(200))

    assert.deepEqual(stripe.customerPaymentMethodLookups, [])
    assert.isTrue(await storedHasPaymentMethod(org.id))
  })

  test('a subscription without discount never looks the customer up', async ({
    client,
    assert,
    cleanup,
  }) => {
    const org = await createOrgWithStripeCustomer({ customerId: CUSTOMER })
    const stripe = swapStripeService()
    cleanup(() => stripe.restore())

    await postStripeWebhook(
      client,
      stripeEvent(
        'customer.subscription.updated',
        stripeSubscription({ id: 'sub_paid', customer: CUSTOMER, priceId: PRICE_IDS.proMonth })
      )
    ).then((r) => r.assertStatus(200))

    assert.deepEqual(stripe.customerPaymentMethodLookups, [])
    assert.deepEqual(stripe.retrievedSubscriptionIds, [])
    assert.isFalse(await storedHasPaymentMethod(org.id))
  })

  test('customer.updated with a default card (portal) flips the state without Stripe call', async ({
    client,
    assert,
    cleanup,
  }) => {
    const org = await createOrgWithStripeCustomer({ customerId: CUSTOMER })
    await seedActiveSubscription(org.id, {
      stripeSubscriptionId: 'sub_free',
      discountCouponId: 'coupon_free',
      discountPercentOff: 100,
      discountDuration: 'repeating',
      discountEnd: DateTime.fromSeconds(FREE_END),
      hasPaymentMethod: false,
    })
    const stripe = swapStripeService()
    cleanup(() => stripe.restore())

    const response = await postStripeWebhook(
      client,
      stripeEvent(
        'customer.updated',
        stripeCustomer({ id: CUSTOMER, defaultPaymentMethod: 'pm_portal' })
      )
    )

    response.assertStatus(200)
    assert.deepEqual(stripe.retrievedSubscriptionIds, [])
    assert.isTrue(await storedHasPaymentMethod(org.id))
  })

  test('customer.updated without default card rereads the subscription', async ({
    client,
    assert,
    cleanup,
  }) => {
    const org = await createOrgWithStripeCustomer({ customerId: CUSTOMER })
    await seedActiveSubscription(org.id, {
      stripeSubscriptionId: 'sub_free',
      discountCouponId: 'coupon_free',
      discountPercentOff: 100,
      discountDuration: 'repeating',
      discountEnd: DateTime.fromSeconds(FREE_END),
      hasPaymentMethod: true,
    })
    const stripe = swapStripeService({ subscription: freeSubscription(null) })
    cleanup(() => stripe.restore())

    await postStripeWebhook(
      client,
      stripeEvent('customer.updated', stripeCustomer({ id: CUSTOMER }))
    ).then((r) => r.assertStatus(200))

    assert.deepEqual(stripe.retrievedSubscriptionIds, ['sub_free'])
    assert.isFalse(await storedHasPaymentMethod(org.id))
  })

  test('customer.updated for an unknown customer is acknowledged and writes nothing', async ({
    client,
    assert,
    cleanup,
  }) => {
    const stripe = swapStripeService()
    cleanup(() => stripe.restore())

    const response = await postStripeWebhook(
      client,
      stripeEvent(
        'customer.updated',
        stripeCustomer({ id: 'cus_unknown', defaultPaymentMethod: 'pm' })
      )
    )

    response.assertStatus(200)
    assert.lengthOf(await Subscription.all(), 0)
  })
})
