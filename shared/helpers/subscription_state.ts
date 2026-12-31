import type { SubscriptionStatus } from '../types/billing.js'

/**
 * Ce que le back-office peut faire d'un abonnement :
 * - `none` : aucun, ou terminé — on peut en offrir un ;
 * - `live` : en cours (mêmes statuts que `SubscriptionService.getActive()`) —
 *   on peut changer le plan ou offrir des mois ;
 * - `unsettled` : encore ouvert chez Stripe sans être en cours. En créer un
 *   second laisserait deux abonnements vivants : cela se règle dans Stripe.
 */
export type SubscriptionState = 'none' | 'live' | 'unsettled'

export function subscriptionState(status: SubscriptionStatus | null): SubscriptionState {
  switch (status) {
    case null:
    case 'canceled':
    case 'incomplete_expired':
      return 'none'
    case 'active':
    case 'trialing':
    case 'past_due':
      return 'live'
    default:
      return 'unsettled'
  }
}
