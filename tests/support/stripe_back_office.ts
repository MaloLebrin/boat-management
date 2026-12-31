import app from '@adonisjs/core/services/app'
import Stripe from 'stripe'
import StripeService from '#services/stripe_service'
import {
  stripeCoupon,
  stripeDiscount,
  stripeSubscription,
  stripeSubscriptionItem,
} from '#tests/support/stripe'

/**
 * Faux **client** Stripe (coupons, clients, abonnements) glissé sous le vrai
 * `StripeService` : les paramètres réellement envoyés à l'API sont ceux du
 * code de production, et les abonnements gardent leur état d'un appel à l'autre.
 */
export interface FakeStripeBackOffice {
  coupons: Stripe.CouponCreateParams[]
  customers: Stripe.CustomerCreateParams[]
  created: Array<{ params: Stripe.SubscriptionCreateParams; idempotencyKey: string | undefined }>
  updated: Array<{ id: string; params: Stripe.SubscriptionUpdateParams }>
  subscriptions: Map<string, Stripe.Subscription>
  /** Erreur levée par le prochain appel d'écriture sur un abonnement. */
  failWith: Error | null
  restore(): void
}

/** Fin des remises limitées, dans le futur et stable. */
export const OFFER_END = Math.floor(Date.UTC(2030, 5, 1) / 1000)

export function stripeRequestError(): Error {
  return new Stripe.errors.StripeInvalidRequestError({
    type: 'invalid_request_error',
    message: 'No such price',
  })
}

export function swapStripeBackOffice(): FakeStripeBackOffice {
  const state: FakeStripeBackOffice = {
    coupons: [],
    customers: [],
    created: [],
    updated: [],
    subscriptions: new Map(),
    failWith: null,
    restore: () => app.container.restore(StripeService),
  }

  const discountFor = (couponId: string): Stripe.Discount => {
    const params = state.coupons.find((coupon) => coupon.id === couponId)
    const months = params?.duration_in_months ?? null
    return stripeDiscount({
      id: `di_${couponId}`,
      coupon: stripeCoupon({
        id: couponId,
        name: params?.name ?? null,
        percentOff: params?.percent_off ?? null,
        duration: params?.duration ?? 'forever',
        durationInMonths: months,
      }),
      promotionCode: null,
      end: months === null ? null : OFFER_END,
    })
  }
  const discountsFrom = (
    wanted: Array<{ coupon?: string; discount?: string }>,
    current: Array<string | Stripe.Discount>
  ) =>
    wanted.flatMap((entry) => {
      if (entry.coupon) return [discountFor(entry.coupon)]
      return current.filter((row) => typeof row !== 'string' && row.id === entry.discount)
    })
  const failIfAsked = () => {
    if (state.failWith) throw state.failWith
  }

  const client = {
    coupons: {
      create: async (params: Stripe.CouponCreateParams) => {
        if (state.coupons.some((coupon) => coupon.id === params.id)) {
          throw new Stripe.errors.StripeInvalidRequestError({
            type: 'invalid_request_error',
            code: 'resource_already_exists',
            message: 'Coupon already exists.',
          })
        }
        state.coupons.push(params)
        return { id: params.id }
      },
    },
    customers: {
      create: async (params: Stripe.CustomerCreateParams) => {
        state.customers.push(params)
        return { id: `cus_offer_${state.customers.length}` }
      },
      retrieve: async (id: string) => ({ id, invoice_settings: {}, default_source: null }),
    },
    subscriptions: {
      create: async (
        params: Stripe.SubscriptionCreateParams,
        options?: { idempotencyKey?: string }
      ) => {
        failIfAsked()
        state.created.push({ params, idempotencyKey: options?.idempotencyKey })
        const subscription = stripeSubscription({
          id: `sub_offer_${state.created.length}`,
          customer: String(params.customer),
          priceId: params.items?.[0].price,
          discounts: discountsFrom(params.discounts || [], []) as Stripe.Discount[],
        })
        state.subscriptions.set(subscription.id, subscription)
        return subscription
      },
      retrieve: async (id: string) => {
        const subscription = state.subscriptions.get(id)
        if (!subscription) throw stripeRequestError()
        return subscription
      },
      update: async (id: string, params: Stripe.SubscriptionUpdateParams) => {
        failIfAsked()
        state.updated.push({ id, params })
        const current = state.subscriptions.get(id)!
        const items = current.items.data.flatMap((item) => {
          const change = params.items?.find((entry) => entry.id === item.id)
          if (change?.deleted) return []
          return change?.price ? [stripeSubscriptionItem(change.price, { id: item.id })] : [item]
        })
        const next = {
          ...current,
          items: { ...current.items, data: items },
          discounts: params.discounts
            ? discountsFrom(params.discounts, current.discounts ?? [])
            : current.discounts,
        } as Stripe.Subscription
        state.subscriptions.set(id, next)
        return next
      },
    },
  }

  app.container.swap(StripeService, () => {
    const service = new StripeService()
    Object.defineProperty(service, 'stripe', { value: client })
    return service
  })

  return state
}
