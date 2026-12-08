import { computed, type ComputedRef } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'
import type { PlanTier } from '../../shared/types/plan'

interface UseBillingReturn {
  currentPlan: ComputedRef<PlanTier | null>
  isStarter: ComputedRef<boolean>
  isPro: ComputedRef<boolean>
  isEnterprise: ComputedRef<boolean>
  canUpgrade: ComputedRef<boolean>
}

export function useBilling(): UseBillingReturn {
  const shared = useSharedProps()

  const currentPlan = computed(() => shared.value.currentPlan ?? null)

  const isStarter = computed(() => currentPlan.value === 'starter')
  const isPro = computed(() => currentPlan.value === 'pro')
  const isEnterprise = computed(() => currentPlan.value === 'enterprise')
  const canUpgrade = computed(
    () => currentPlan.value !== 'enterprise' && currentPlan.value !== null
  )

  return {
    currentPlan,
    isStarter,
    isPro,
    isEnterprise,
    canUpgrade,
  }
}
