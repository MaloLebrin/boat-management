import type { SubscriptionStatus, BillingInterval } from '../types/billing.js'
import type { MrrSubscriptionInput } from '../types/admin.js'
import {
  ADDON_PRICES,
  MODULE_PRICES,
  PLAN_PRICES,
  type PlanAddon,
  type PlanModule,
  type PlanPrice,
} from '../types/plan.js'

/**
 * MRR estimé d'un abonnement d'après le **barème du code** (#1155), en
 * centimes d'euro, arrondi au centime. Ce n'est pas le chiffre Stripe : un
 * prix négocié hors barème, une proration ou une taxe ne s'y voient pas.
 *
 * - Seuls `active` et `past_due` comptent : un essai ne paie pas encore, un
 *   impayé est encore dû.
 * - Un abonnement annuel compte pour un douzième de son total annuel.
 * - Modules et add-ons s'ajoutent avec leur quantité (l'appelant ne passe que
 *   ceux de `source = 'subscription'` : un module offert ne rapporte rien).
 * - Une remise en cours s'applique au total, comme un coupon Stripe sur la
 *   facture : pourcentage, ou montant fixe ramené au mois pour un annuel. Une
 *   remise dont la fin est passée ne compte plus. Une période offerte (100 %)
 *   vaut donc zéro.
 */
export const MRR_STATUSES: readonly SubscriptionStatus[] = ['active', 'past_due']

function monthlyCents(price: PlanPrice, interval: BillingInterval): number {
  return interval === 'year' ? (price.annualTotal * 100) / 12 : price.monthly * 100
}

function itemPrice(key: PlanModule | PlanAddon): PlanPrice {
  return key in MODULE_PRICES ? MODULE_PRICES[key as PlanModule] : ADDON_PRICES[key as PlanAddon]
}

function discountIsActive(sub: MrrSubscriptionInput, now: Date): boolean {
  if (sub.discountEnd === null) return true
  const end = new Date(sub.discountEnd)
  return Number.isNaN(end.getTime()) || end.getTime() > now.getTime()
}

export function estimateMonthlyRevenueCents(
  sub: MrrSubscriptionInput,
  now: Date = new Date()
): number {
  if (!MRR_STATUSES.includes(sub.status)) return 0

  let gross = monthlyCents(PLAN_PRICES[sub.planTier], sub.billingInterval)
  for (const item of sub.items) {
    gross += monthlyCents(itemPrice(item.key), sub.billingInterval) * Math.max(0, item.quantity)
  }

  let net = gross
  if (discountIsActive(sub, now)) {
    if (sub.discountPercentOff !== null) {
      net = gross * (1 - Math.min(100, Math.max(0, sub.discountPercentOff)) / 100)
    } else if (sub.discountAmountOffCents !== null) {
      const perMonth =
        sub.billingInterval === 'year'
          ? sub.discountAmountOffCents / 12
          : sub.discountAmountOffCents
      net = gross - perMonth
    }
  }
  return Math.max(0, Math.round(net))
}
