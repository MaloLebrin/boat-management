import { usePage } from '@inertiajs/vue3'
import { computed, type ComputedRef } from 'vue'
import type { TagOptionsProps, TagSummary } from '#shared/types/tag'

/**
 * Catalogue de tags servi par la page courante (`tagOptions`, #1255).
 *
 * Lu dans les props de page, comme `useEngineCatalog` : les formulaires de la
 * fiche bateau sont montés à plusieurs niveaux de profondeur. Vide tant que la
 * prop différée n'est pas arrivée : on peut déjà saisir un tag, seule
 * l'autocomplétion manque.
 */
export function useTagOptions(): ComputedRef<readonly TagSummary[]> {
  const page = usePage<Partial<TagOptionsProps>>()
  return computed(() => page.props.tagOptions ?? [])
}
