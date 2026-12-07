import { router, usePage } from '@inertiajs/vue3'
import { computed, getCurrentInstance, onMounted, ref, watch } from 'vue'
import { PLAN_LIMITS, type PlanTier } from '#shared/types/plan'
import type {
  AssistantAiUsageProps,
  AssistantConversationProps,
  AssistantStarterProps,
} from '#shared/types/assistant'
import { createClientSingleton, isServerRender } from '~/utils/client_singleton'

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
}))
let restoredFromStorage = false

function persistOpen(open: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, open ? '1' : '0')
  } catch {
    // Stockage indisponible (navigation privée…) : l'état reste en mémoire.
  }
}

function loadConversation() {
  router.reload({ only: ['assistantConversation'] })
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
  const page = usePage()
  const { isOpen, conversation, aiUsage, starters, hasLoaded } = useAssistantPanelState()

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
    () => page.props.assistantConversation,
    (value) => {
      if (value === undefined) return
      // Prop enveloppée : le serializer Inertia refuse une prop résolue à `null`.
      const wrapped = value as {
        conversation: AssistantConversationProps | null
        aiUsage?: AssistantAiUsageProps | null
        starters?: AssistantStarterProps[]
      }
      conversation.value = wrapped.conversation
      aiUsage.value = wrapped.aiUsage ?? null
      starters.value = wrapped.starters ?? []
      hasLoaded.value = true
    },
    { immediate: true }
  )

  const canUseAI = computed(() => {
    const plan = (page.props.currentPlan as PlanTier | undefined) ?? 'starter'
    return PLAN_LIMITS[plan].canUseAI
  })

  function open() {
    isOpen.value = true
    persistOpen(true)
    ensureLoaded()
  }

  /**
   * Charge la conversation si elle ne l'a jamais été — appelé à l'ouverture ET
   * au montage du panneau (après un rechargement complet, le panneau peut
   * démarrer déjà ouvert via localStorage sans que `open()` soit appelé).
   */
  function ensureLoaded() {
    if (!hasLoaded.value && canUseAI.value) loadConversation()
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
    canUseAI,
    open,
    close,
    toggle,
    ensureLoaded,
  }
}
