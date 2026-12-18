import type Subscription from '#models/subscription'
import { freePeriodEnd } from '#shared/helpers/free_period'
import type { SubscriptionDiscountInfo, SubscriptionInfo } from '#shared/types/billing'

/** Remise active de l'abonnement, ou `null` sans coupon (#955). */
export function toSubscriptionDiscountInfo(sub: Subscription): SubscriptionDiscountInfo | null {
  if (!sub.discountCouponId || !sub.discountDuration) return null

  return {
    couponId: sub.discountCouponId,
    promoCode: sub.discountPromoCode,
    name: sub.discountName,
    percentOff: sub.discountPercentOff,
    amountOffCents: sub.discountAmountOffCents,
    currency: sub.discountCurrency,
    duration: sub.discountDuration,
    durationInMonths: sub.discountDurationInMonths,
    end: sub.discountEnd?.toISO() ?? null,
  }
}

/** Fin de la période offerte en cours (#1144), `null` hors période offerte. */
export function subscriptionFreePeriodEnd(
  sub: Subscription,
  now: Date = new Date()
): string | null {
  return freePeriodEnd(
    {
      status: sub.status,
      discountPercentOff: sub.discountPercentOff,
      discountDuration: sub.discountDuration,
      discountEnd: sub.discountEnd?.toISO() ?? null,
    },
    now
  )
}

export function toSubscriptionInfo(sub: Subscription): SubscriptionInfo {
  return {
    id: sub.id,
    status: sub.status,
    planTier: sub.planTier,
    billingInterval: sub.billingInterval,
    currentPeriodEnd: sub.currentPeriodEnd.toISO()!,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    discount: toSubscriptionDiscountInfo(sub),
    hasPaymentMethod: sub.hasPaymentMethod,
    freePeriodEndsAt: subscriptionFreePeriodEnd(sub),
  }
}
