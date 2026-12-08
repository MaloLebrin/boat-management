import { computed, type ComputedRef } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'

interface UseCurrentUserReturn {
  /** Identifiant de l'utilisateur connecté, `null` hors session. */
  currentUserId: ComputedRef<number | null>
}

/** Utilisateur connecté, lu sur la prop partagée `user` d'Inertia. */
export function useCurrentUser(): UseCurrentUserReturn {
  const shared = useSharedProps()

  const currentUserId = computed(() => shared.value.user?.id ?? null)

  return { currentUserId }
}
