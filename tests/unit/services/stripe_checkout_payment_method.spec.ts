import { test } from '@japa/runner'
import type Stripe from 'stripe'
import StripeService, {
  customerDefaultPaymentMethod,
  subscriptionDefaultPaymentMethod,
} from '#services/stripe_service'

/**
 * Checkout sans carte quand rien n'est dû (#1144) : la session passe toujours
 * `payment_method_collection: 'if_required'`. C'est Stripe qui décide — un
 * premier montant non nul (sans remise ou remise partielle) exige une carte.
 */
function capturingService(): {
  service: StripeService
  calls: Stripe.Checkout.SessionCreateParams[]
} {
  const calls: Stripe.Checkout.SessionCreateParams[] = []
  const service = new StripeService()
  Object.defineProperty(service, 'stripe', {
    value: {
      checkout: {
        sessions: {
          create: async (params: Stripe.Checkout.SessionCreateParams) => {
            calls.push(params)
            return { id: 'cs_1', url: 'https://checkout.stripe.test/1' }
          },
        },
      },
    },
  })
  return { service, calls }
}

const checkout = {
  customerId: 'cus_1',
  priceIds: ['price_test_pro_month'],
  successUrl: 'https://app.test/ok',
  cancelUrl: 'https://app.test/ko',
}

test.group('StripeService checkout — payment method collection', () => {
  test('without a promo code: if_required, no discount', async ({ assert }) => {
    const { service, calls } = capturingService()

    await service.createCheckoutSession(checkout)

    assert.lengthOf(calls, 1)
    assert.equal(calls[0].payment_method_collection, 'if_required')
    assert.equal(calls[0].mode, 'subscription')
    assert.notProperty(calls[0], 'discounts')
    assert.notProperty(calls[0], 'allow_promotion_codes')
  })

  test('with a promo code: if_required and the code pre-applied', async ({ assert }) => {
    const { service, calls } = capturingService()

    await service.createCheckoutSession({ ...checkout, promotionCodeId: 'promo_free' })

    assert.equal(calls[0].payment_method_collection, 'if_required')
    assert.deepEqual(calls[0].discounts, [{ promotion_code: 'promo_free' }])
    assert.notProperty(calls[0], 'allow_promotion_codes')
  })
})

test.group('Stripe default payment method readers', () => {
  test('customer: invoice default, legacy source, none, deleted', ({ assert }) => {
    const customer = (fields: Record<string, unknown>) => fields as unknown as Stripe.Customer
    assert.isTrue(
      customerDefaultPaymentMethod(customer({ invoice_settings: { default_payment_method: 'pm' } }))
    )
    assert.isTrue(
      customerDefaultPaymentMethod(
        customer({ invoice_settings: { default_payment_method: null }, default_source: 'card' })
      )
    )
    assert.isFalse(
      customerDefaultPaymentMethod(
        customer({ invoice_settings: { default_payment_method: null }, default_source: null })
      )
    )
    assert.isFalse(
      customerDefaultPaymentMethod({
        id: 'cus',
        deleted: true,
      } as unknown as Stripe.DeletedCustomer)
    )
  })

  test('subscription: default payment method or source', ({ assert }) => {
    const sub = (fields: Record<string, unknown>) => fields as unknown as Stripe.Subscription
    assert.isTrue(subscriptionDefaultPaymentMethod(sub({ default_payment_method: 'pm' })))
    assert.isTrue(subscriptionDefaultPaymentMethod(sub({ default_source: 'card' })))
    assert.isFalse(subscriptionDefaultPaymentMethod(sub({ default_payment_method: null })))
  })
})
