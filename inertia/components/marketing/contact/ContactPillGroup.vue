<script setup lang="ts">
interface PillOption {
  value: string
  label: string
}

/**
 * Pastilles à choix unique. De vrais boutons radio, et un état coché porté par
 * le CSS : le choix se voit et s'envoie même sans JavaScript (#1246).
 */
withDefaults(
  defineProps<{
    name: string
    /** `id` du libellé visible du groupe. */
    labelledby: string
    options: PillOption[]
    layout?: 'wrap' | 'row'
  }>(),
  { layout: 'wrap' }
)

const model = defineModel<string>({ required: true })
</script>

<template>
  <div
    role="radiogroup"
    :aria-labelledby="labelledby"
    :class="layout === 'row' ? 'flex gap-2' : 'flex flex-wrap gap-2'"
  >
    <label
      v-for="option in options"
      :key="option.value"
      :class="[
        'relative cursor-pointer border border-bone bg-surface-elevated text-center text-sm font-medium text-fg-muted transition-colors',
        'not-has-checked:hover:bg-cream/50 has-checked:border-brand has-checked:bg-cream has-checked:font-semibold has-checked:text-fg',
        'has-focus-visible:ring-2 has-focus-visible:ring-brand/30',
        layout === 'row' ? 'flex-1 rounded-xl py-3' : 'rounded-lg px-3 py-1.5',
      ]"
    >
      <input v-model="model" type="radio" :name="name" :value="option.value" class="sr-only" />
      {{ option.label }}
    </label>
  </div>
</template>
