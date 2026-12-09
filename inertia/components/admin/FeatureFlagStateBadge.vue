<script setup lang="ts">
import { computed } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useT } from '~/composables/use_t'

const props = defineProps<{
  /** `null` : aucun état global enregistré, le défaut du code s'applique. */
  globalEnabled: boolean | null
  defaultEnabled: boolean
}>()

const { t } = useT()

const enabled = computed(() => props.globalEnabled ?? props.defaultEnabled)
const label = computed(() => {
  if (props.globalEnabled === null) {
    return t(
      props.defaultEnabled
        ? 'admin.featureFlags.state.defaultOn'
        : 'admin.featureFlags.state.defaultOff'
    )
  }
  return t(enabled.value ? 'admin.featureFlags.state.on' : 'admin.featureFlags.state.off')
})
</script>

<template>
  <BaseBadge :variant="enabled ? 'success' : 'danger'" data-testid="feature-flag-state">
    {{ label }}
  </BaseBadge>
</template>
