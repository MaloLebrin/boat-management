import type { DateTime } from 'luxon'
import type { PlanModule, PlanTier } from './plan.js'

export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'incomplete'
  | 'incomplete_expired'
  | 'unpaid'
  | 'paused'

export type BillingInterval = 'month' | 'year'

/** Durée d'un coupon Stripe : `once` (première facture), `repeating` (N mois), `forever`. */
export type DiscountDuration = 'forever' | 'once' | 'repeating'

/**
 * Détail d'une remise Stripe (coupon), tel qu'il est affiché et persisté (#955).
 * Un coupon porte **soit** `percentOff` **soit** `amountOffCents` + `currency`.
 */
export interface DiscountDetails {
  couponId: string
  /** Code promo saisi par le client (ex. `BIENVENUE20`), `null` pour un coupon posé sans code. */
  promoCode: string | null
  name: string | null
  percentOff: number | null
  amountOffCents: number | null
  currency: string | null
  duration: DiscountDuration
  /** Nombre de mois — `repeating` uniquement. */
  durationInMonths: number | null
}

/** Code promo résolu chez Stripe et valide — prêt pour `discounts: [{ promotion_code }]`. */
export interface ResolvedPromoCode extends DiscountDetails {
  promotionCodeId: string
}

/** Remise active sur l'abonnement, lue depuis `subscriptions.discount_*`. */
export interface SubscriptionDiscountInfo extends DiscountDetails {
  /** Fin de la remise (ISO) — `repeating` uniquement, `null` pour `once`/`forever`. */
  end: string | null
}

/** Pourquoi un code promo est refusé au checkout (#955). */
export type PromoCodeRejectReason = 'notFound' | 'expired' | 'exhausted' | 'notApplicable'

/** Verdict du pré-contrôle local d'un code promo (`evaluatePromotionCode`). */
export type PromoCodeEvaluation =
  | { ok: true; value: ResolvedPromoCode }
  | { ok: false; reason: PromoCodeRejectReason }

/** Remise lue sur un abonnement Stripe, avec sa date de fin (`repeating`). */
export interface SyncedDiscount extends DiscountDetails {
  end: DateTime | null
}

/** Ce que la synchro lit chez Stripe hors transaction, puis persiste (#955, #1144). */
export interface SyncedBillingState {
  discount: SyncedDiscount | null
  /** Moyen de paiement par défaut sur l'abonnement ou le client. */
  hasPaymentMethod: boolean
}

export interface SubscriptionInfo {
  id: number
  status: SubscriptionStatus
  planTier: PlanTier
  billingInterval: BillingInterval
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  /** Remise en cours, `null` sans coupon (#955). */
  discount: SubscriptionDiscountInfo | null
  /** Un moyen de paiement par défaut existe chez Stripe (abonnement ou client, #1144). */
  hasPaymentMethod: boolean
  /** Fin (ISO) de la période offerte en cours (coupon à 100 %), `null` sinon (#1144). */
  freePeriodEndsAt: string | null
}

/** Abonnement dont la période offerte touche à sa fin, candidat au rappel J-7 (#1144). */
export interface FreePeriodReminderCandidate {
  subscriptionId: number
  organizationId: number
  /** Fin de la période offerte (ISO) — aussi la clé d'idempotence du rappel. */
  endsAt: string
}

/** Bilan d'un passage du job de rappel J-7 (#1144). */
export interface FreePeriodReminderRunResult {
  /** Abonnements dans la fenêtre du rappel. */
  candidates: number
  /** Rappels effectivement envoyés (réservés par ce passage). */
  reminded: number
}

export interface CheckoutPayload {
  planTier: 'pro' | 'enterprise'
  interval: BillingInterval
  /** Modules add-ons souscrits à la souscription — Pro uniquement (épic #327). */
  modules?: PlanModule[]
  /** Code promo Stripe, vérifié côté serveur avant la session Checkout (#955). */
  promoCode?: string
}

/**
 * Une ligne du barème (`PLAN_PRICES`, `MODULE_PRICES`, `ADDON_PRICES`) telle
 * qu'elle doit exister dans le catalogue Stripe (#612). Le code affiche ces
 * montants, Stripe les facture : rien ne garantissait jusqu'ici qu'ils
 * concordent — c'est ainsi qu'un total annuel Entreprise de 950 € a pu être
 * annoncé alors que Stripe facturait 948.
 */
export interface ExpectedPrice {
  /** Libellé lisible, ex. `enterprise / year` ou `module charter / month`. */
  label: string
  /** Nom de la variable d'environnement portant l'identifiant de prix Stripe. */
  envVar: string
  /** Identifiant Stripe résolu, ou `null` si la variable n'est pas renseignée. */
  priceId: string | null
  /** Montant attendu en centimes — l'unité dans laquelle Stripe stocke les prix. */
  amountCents: number
  interval: BillingInterval
}

/** Nature de l'écart constaté entre le barème du code et le catalogue Stripe. */
export type PriceMismatchReason = 'amount' | 'currency' | 'interval' | 'inactive' | 'unreadable'

/** Écart constaté sur un prix, tel que rapporté par `pricing:check`. */
export interface PriceMismatch {
  label: string
  priceId: string
  reason: PriceMismatchReason
  expected: string
  actual: string
}

/** Résultat d'une confrontation complète du barème au catalogue Stripe. */
export interface PricingCheckReport {
  /** Prix effectivement lus chez Stripe et conformes. */
  matched: ExpectedPrice[]
  /** Prix non vérifiés faute d'identifiant configuré. */
  skipped: ExpectedPrice[]
  mismatches: PriceMismatch[]
}
