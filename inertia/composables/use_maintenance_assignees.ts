import { usePage } from '@inertiajs/vue3'
import { computed, type ComputedRef } from 'vue'
import { useKeptPageProp } from '~/composables/use_kept_deferred_props'
import type { MaintenanceAssigneeOption } from '#shared/types/maintenance'

/**
 * Membres à qui confier une tâche (#868), lus sur la prop de page
 * `maintenanceAssignees` que posent la fiche bateau et le planning. Les
 * formulaires rendus ailleurs n'ont pas la prop : la liste est vide et le
 * sélecteur ne s'affiche pas, plutôt que d'imposer la prop à chaque page qui
 * liste des tâches.
 *
 * Prop différée de la fiche bateau : gardée pendant son rechargement (#1287),
 * sinon une saisie refusée puis renvoyée aussitôt partirait sans responsable.
 */
export function useMaintenanceAssignees(): ComputedRef<MaintenanceAssigneeOption[]> {
  const page = usePage()
  const assignees = useKeptPageProp(
    () => page?.props?.maintenanceAssignees as MaintenanceAssigneeOption[] | undefined
  )
  return computed(() => assignees.value ?? [])
}
