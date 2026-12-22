import { router } from '@inertiajs/vue3'
import { computed, getCurrentInstance, onMounted, ref, watch } from 'vue'
import { PLAN_LIMITS } from '#shared/types/plan'
import type {
  AssistantAiUsageProps,
  AssistantConversationProps,
  AssistantStarterProps,
} from '#shared/types/assistant'
import { createClientSingleton, isServerRender } from '~/utils/client_singleton'
import { useSharedProps } from '~/composables/use_shared_props'

const STORAGE_KEY = 'fleetai:assistant:open'

/**
 * État partagé entre l'entrée sidebar, le layout et le panneau ; il survit aux
 * navigations Inertia (le layout par défaut est persistant). Singleton côté
 * navigateur seulement : pendant le rendu serveur, chaque appel reçoit un état
 * neuf, le module y étant partagé entre toutes les requêtes (#1074).
 */
const useAssistantPanelState = createClientSingleton(() => ({
  isOpen: ref(false),
  conversation: ref<AssistantConversationProps | null>(null),
  /** Consommation IA du mois (#642) — rendue en pied de panneau. */
  aiUsage: ref<AssistantAiUsageProps | null>(null),
  /** Suggestions de démarrage (fil vide) — construites côté serveur, texte i18n. */
  starters: ref<AssistantStarterProps[]>([]),
  /** La prop `assistantConversation` a été chargée au moins une fois. */
  hasLoaded: ref(false),
  /** Un chargement s'est terminé, réussi ou non : ne plus attendre la prop. */
  loadSettled: ref(false),
}))
let restoredFromStorage = false

function persistOpen(open: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, open ? '1' : '0')
  } catch {
    // Stockage indisponible (navigation privée…) : l'état reste en mémoire.
  }
}

/**
 * Panneau du copilote FleetAi.
 *
 * La conversation vit dans la prop partagée « optional » `assistantConversation`
 * (évaluée uniquement sur partial reload) : chaque appelant pose un watch qui
 * recopie la prop dans l'état partagé quand elle est présente — les visites qui
 * l'omettent ne blanchissent donc pas le panneau.
 */
export function useAssistantPanel() {
  const shared = useSharedProps()
  const { isOpen, conversation, aiUsage, starters, hasLoaded, loadSettled } =
    useAssistantPanelState()

  // Le serveur rend toujours le panneau fermé : relire `localStorage` dès le
  // `setup` ferait diverger le premier rendu client du HTML reçu (écart
  // d'hydratation). La restauration attend donc le montage.
  if (!restoredFromStorage && !isServerRender()) {
    restoredFromStorage = true
    const restore = () => {
      try {
        isOpen.value = localStorage.getItem(STORAGE_KEY) === '1'
      } catch {
        isOpen.value = false
      }
    }
    if (getCurrentInstance()) onMounted(restore)
    else restore()
  }

  watch(
    () => shared.value.assistantConversation,
    (wrapped) => {
      // Prop enveloppée : le serializer Inertia refuse une prop résolue à `null`.
      if (wrapped === undefined) return
      conversation.value = wrapped.conversation
      aiUsage.value = wrapped.aiUsage ?? null
      starters.value = wrapped.starters ?? []
      hasLoaded.value = true
    },
    { immediate: true }
  )

  const canUseAI = computed(() => {
    const plan = shared.value.currentPlan ?? 'starter'
    return PLAN_LIMITS[plan].canUseAI
  })

  /** Aucune réponse encore reçue : on ignore si un fil est ouvert. */
  const isAwaitingLoad = computed(() => !hasLoaded.value && !loadSettled.value)

  function loadConversation() {
    router.reload({
      only: ['assistantConversation'],
      // Échec compris : le panneau ne doit pas rester vide.
      onFinish: () => {
        loadSettled.value = true
      },
    })
  }

  function open() {
    isOpen.value = true
    persistOpen(true)
    ensureLoaded()
  }

  /**
   * Charge la conversation si elle ne l'a jamais été — appelé à l'ouverture ET
   * au montage du panneau (après un rechargement complet, le panneau peut
   * démarrer déjà ouvert via localStorage sans que `open()` soit appelé).
   * Plan sans IA compris : un fil ouvert avant une rétrogradation doit rester
   * visible pour pouvoir être refusé ou archivé (#1195).
   */
  function ensureLoaded() {
    if (!hasLoaded.value) loadConversation()
  }

  function close() {
    isOpen.value = false
    persistOpen(false)
  }

  function toggle() {
    if (isOpen.value) {
      close()
      return
    }
    open()
  }

  return {
    isOpen,
    conversation,
    aiUsage,
    starters,
    hasLoaded,
    isAwaitingLoad,
    canUseAI,
    open,
    close,
    toggle,
    ensureLoaded,
  }
}
