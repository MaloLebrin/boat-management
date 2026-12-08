import type { Data } from '@generated/data'
import { usePage } from '@inertiajs/vue3'
import { computed, type ComputedRef } from 'vue'
import type { OrganizationType } from '#shared/types/organization'
import type { PlanTier } from '#shared/types/plan'

/**
 * Contrat des props partagées Inertia (#1062).
 *
 * Il n'est écrit nulle part à la main : `Data.SharedProps` est inféré du retour
 * de `InertiaMiddleware.share()` (`app/middleware/inertia_middleware.ts`) par
 * le générateur d'AdonisJS. Un champ renommé ou retiré côté middleware casse
 * donc `pnpm typecheck` chez chaque lecteur, au lieu d'arriver `undefined` en
 * recette.
 *
 * Deux champs sont resserrés ici : l'inférence d'`always()` élargit une union
 * de littéraux accompagnée d'`undefined` (`PlanTier | undefined`) en
 * `string | undefined`. Le middleware sert bien un `PlanTier` et un
 * `OrganizationType` ; seul le type généré les perd.
 */
export type SharedProps = Omit<Data.SharedProps, 'currentPlan' | 'organizationType'> & {
  currentPlan?: PlanTier
  organizationType?: OrganizationType
}

/**
 * Props partagées de la page courante, typées une seule fois.
 *
 * Toujours lire à travers le `ComputedRef` renvoyé (`shared.value.user`) : une
 * navigation Inertia remplace l'objet `page.props`, une référence capturée
 * au montage resterait figée sur la page précédente.
 */
export function useSharedProps(): ComputedRef<SharedProps> {
  const page = usePage<SharedProps>()
  return computed(() => page.props)
}

/**
 * Même contrat, pour une page reçue hors d'un composant — typiquement
 * `event.detail.page` dans un écouteur `router.on('success', …)`, dont les
 * props ne sont pas typées par le client Inertia.
 */
export function sharedPropsOf(page: { props: object }): SharedProps {
  return page.props as SharedProps
}
