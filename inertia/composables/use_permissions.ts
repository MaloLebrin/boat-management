import { computed } from 'vue'
import type { Capability } from '#shared/types/permissions'
import { useSharedProps } from '~/composables/use_shared_props'

export function usePermissions() {
  const shared = useSharedProps()

  const permissions = computed(() => shared.value.permissions ?? null)
  const role = computed(() => permissions.value?.role ?? null)
  const capabilitySet = computed(() => new Set(permissions.value?.capabilities ?? []))

  return {
    role,
    isAdmin: computed(() => role.value === 'admin'),
    isMember: computed(() => role.value === 'member'),
    isMechanic: computed(() => role.value === 'mechanic'),
    isBoatOwner: computed(() => role.value === 'boat_owner'),
    can: (capability: Capability) => capabilitySet.value.has(capability),
  }
}
