import { computed, type ComputedRef } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'

interface UseFlashReturn {
  successMessage: ComputedRef<string | null>
  errorMessage: ComputedRef<string | null>
}

export function useFlash(): UseFlashReturn {
  const shared = useSharedProps()

  const successMessage = computed(() => shared.value.flash?.success ?? null)
  const errorMessage = computed(() => shared.value.flash?.error ?? null)

  return {
    successMessage,
    errorMessage,
  }
}
