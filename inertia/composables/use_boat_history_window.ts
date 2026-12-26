import { router, usePage } from '@inertiajs/vue3'
import { ref, type ComputedRef, type Ref } from 'vue'
import { useKeptPageProp } from '~/composables/use_kept_deferred_props'
import {
  boatHistoryLimitParam,
  boatHistoryWindowProp,
} from '../../shared/helpers/boat_history_window'
import type { BoatHistoryList, BoatHistoryWindowProps } from '../../shared/types/boat_history'

type WindowOf<L extends BoatHistoryList> = BoatHistoryWindowProps[`${L}Window`]

interface UseBoatHistoryWindowReturn<L extends BoatHistoryList> {
  /** Fenêtre servie par la fiche, `undefined` tant que le groupe différé n'est pas arrivé. */
  historyWindow: ComputedRef<WindowOf<L> | undefined>
  loading: Ref<boolean>
  /** « Afficher plus ancien » : élargit la borne et recharge la seule liste. */
  loadOlder: () => void
}

/**
 * Historique borné d'un onglet de la fiche bateau (#1069). La fenêtre est lue
 * depuis les props de page (`<liste>Window`) plutôt que passée par
 * `BoatShowTabContent` ; « Afficher plus ancien » est un partial reload de la
 * liste et de sa fenêtre — jamais un `fetch`. La borne reste dans l'URL
 * (`<liste>Limit`) : une mutation qui redirige en arrière garde l'historique
 * déjà déplié.
 */
export function useBoatHistoryWindow<L extends BoatHistoryList>(
  list: L
): UseBoatHistoryWindowReturn<L> {
  const page = usePage<Partial<BoatHistoryWindowProps>>()
  const windowProp = boatHistoryWindowProp(list)
  // `props` absent hors d'une visite Inertia (composant monté seul) : pas de
  // fenêtre, l'onglet retombe sur ses comptes locaux.
  const historyWindow = useKeptPageProp(() => page.props?.[windowProp] as WindowOf<L> | undefined)
  const loading = ref(false)

  function loadOlder() {
    const current = historyWindow.value
    if (!current?.hasMore || loading.value) return
    router.reload({
      only: [list, windowProp],
      data: { [boatHistoryLimitParam(list)]: current.nextLimit },
      onStart: () => (loading.value = true),
      onFinish: () => (loading.value = false),
    })
  }

  return { historyWindow, loading, loadOlder }
}
