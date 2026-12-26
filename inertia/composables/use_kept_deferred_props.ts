import { usePage } from '@inertiajs/vue3'
import { computed, type ComputedRef } from 'vue'
import { pathOf } from '~/composables/use_page_transition_key'

interface KeptProps<T> {
  owner: unknown
  props: T
}

/**
 * Props différées gardées pendant leur rechargement (#1287).
 *
 * Toute visite complète — donc aussi la réponse à un formulaire, acceptée ou
 * refusée — ressert la page **sans** ses props `inertia.defer` : elles repassent
 * à `undefined` jusqu'à la requête partielle qui suit. Un écran qui les attend
 * pour s'afficher démontait alors son contenu, et la saisie refusée avec.
 *
 * On rend donc la dernière valeur connue tant que la nouvelle n'est pas
 * arrivée. `undefined` garde son sens au premier chargement, et `owner` borne
 * la mémoire : les données d'un bateau ne servent jamais pour un autre.
 */
export function useKeptDeferredProps<T extends object>(
  served: () => T,
  owner: () => unknown
): ComputedRef<T> {
  const kept = computed<KeptProps<T>>((previous) => {
    const props = { ...served() }
    const currentOwner = owner()
    if (previous && previous.owner === currentOwner) {
      for (const key of Object.keys(props) as (keyof T)[]) {
        if (props[key] === undefined) props[key] = previous.props[key]
      }
    }
    return { owner: currentOwner, props }
  })
  return computed(() => kept.value.props)
}

/**
 * Même garde pour une prop différée lue par `usePage()`, sans passer par les
 * props du composant. Elle vaut pour le chemin de la page : `/boats/13` et
 * `/boats/14` ne partagent rien.
 */
export function useKeptPageProp<T>(read: () => T | undefined): ComputedRef<T | undefined> {
  const page = usePage()
  const kept = useKeptDeferredProps(
    () => ({ value: read() }),
    () => pathOf(page?.url ?? '')
  )
  return computed(() => kept.value.value)
}
