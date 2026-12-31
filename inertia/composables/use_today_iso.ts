import { computed, type ComputedRef } from 'vue'
import { isServerRender } from '~/utils/client_singleton'
import { isHydrating } from '~/utils/hydration'
import { todayDateInputValue } from '~/utils/local_datetime'

/**
 * Jour courant du navigateur (`YYYY-MM-DD`), pour un rendu qui en dépend :
 * badge « en retard », tri par échéance…
 *
 * Le serveur ignore le fuseau du navigateur : comme `useDateFormat()` (#1193),
 * le HTML serveur et le premier rendu client prennent le jour UTC, puis la
 * valeur passe au jour local avant que le navigateur ne peigne.
 *
 * Dans un gestionnaire d'événement ou un `onMounted`, appeler directement
 * `todayDateInputValue()`.
 */
export function useTodayIso(): ComputedRef<string> {
  return computed(() =>
    isServerRender() || isHydrating.value
      ? new Date().toISOString().slice(0, 10)
      : todayDateInputValue()
  )
}
