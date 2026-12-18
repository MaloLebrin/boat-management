import type { DiscountDuration, SubscriptionStatus } from '../types/billing.js'

/**
 * Période offerte d'un abonnement (#1144) : un coupon Stripe à **100 %** sur
 * une durée donnée (`repeating`), seul moyen d'offrir un plan (décision #1140).
 *
 * - `forever` n'a pas de fin : rien à rappeler.
 * - `once` n'est pas suivi : Stripe retire la remise de l'abonnement dès la
 *   première facture, la période offerte n'est donc plus lisible ensuite.
 * - Seuls `active` et `trialing` comptent : un abonnement `past_due` est déjà
 *   en relances et garde l'affichage de son statut.
 */
export interface FreePeriodSource {
  status: SubscriptionStatus
  discountPercentOff: number | null
  discountDuration: DiscountDuration | null
  /** Fin de la remise (ISO), `null` sans remise `repeating`. */
  discountEnd: string | null
}

/** Rappel envoyé quand la période offerte se termine dans ce nombre de jours. */
export const FREE_PERIOD_REMINDER_DAYS = 7

const FREE_PERIOD_STATUSES: readonly SubscriptionStatus[] = ['active', 'trialing']

/**
 * Fin (ISO) de la période offerte en cours, ou `null` s'il n'y en a pas — ou
 * plus : une remise dont la fin est passée ne compte pas.
 */
export function freePeriodEnd(source: FreePeriodSource, now: Date = new Date()): string | null {
  if (!FREE_PERIOD_STATUSES.includes(source.status)) return null
  if (source.discountPercentOff === null || source.discountPercentOff < 100) return null
  if (source.discountDuration !== 'repeating' || source.discountEnd === null) return null

  const end = new Date(source.discountEnd)
  if (Number.isNaN(end.getTime()) || end.getTime() <= now.getTime()) return null
  return source.discountEnd
}
