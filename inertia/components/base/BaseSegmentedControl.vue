<script setup lang="ts">
import { inject } from 'vue'
import { FIELD_ARIA_KEY } from '~/utils/field_aria'

defineProps<{
  modelValue: string | number
  options: Array<{ value: string | number; label: string }>
}>()

defineEmits<{
  (e: 'update:modelValue', value: string | number): void
}>()

/** Dans un `BaseField`, son libellé nomme le groupe (#1279). */
const fieldLabelId = inject(FIELD_ARIA_KEY, null)?.labelId
</script>

<template>
  <div class="flex flex-wrap gap-2" role="group" :aria-labelledby="fieldLabelId">
    <!-- raw <button> intentional: ce composant gère lui-même les classes actif/inactif, BaseButton impose un variant qui entrerait en conflit (cf. BaseTabs) -->
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="modelValue === option.value"
      :class="[
        'rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
        modelValue === option.value
          ? 'bg-brand text-on-brand'
          : 'bg-surface-muted text-fg-muted hover:bg-surface-elevated hover:text-fg',
      ]"
      @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
