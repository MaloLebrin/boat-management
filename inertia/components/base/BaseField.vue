<script setup lang="ts">
import { computed, provide, useId } from 'vue'
import { FIELD_ARIA_KEY } from '~/utils/field_aria'

const props = defineProps<{
  label?: string
  hint?: string
  error?: string
  htmlFor?: string
}>()

/**
 * Ids de l'aide et de l'erreur (#959) : dérivés de l'id du contrôle quand il
 * est connu, sinon de `useId()` — stable entre le rendu serveur et
 * l'hydratation. Le contrôle les reçoit par le slot (`describedBy`) ou, pour un
 * contrôle `Base*` imbriqué, par injection.
 */
const uid = useId()
const baseId = computed(() => props.htmlFor || uid)
const labelId = computed(() => `${baseId.value}-label`)
const hintId = computed(() => `${baseId.value}-hint`)
const errorId = computed(() => `${baseId.value}-error`)

const invalid = computed(() => Boolean(props.error))
const describedBy = computed(() => {
  if (props.error) return errorId.value
  return props.hint ? hintId.value : undefined
})

provide(FIELD_ARIA_KEY, { describedBy, invalid })
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div v-if="label || $slots['label-right']" class="flex items-baseline justify-between">
      <label v-if="label" :id="labelId" :for="htmlFor" class="text-sm font-semibold text-fg">
        {{ label }}
      </label>
      <slot name="label-right" />
    </div>
    <div class="flex flex-col gap-1">
      <slot
        :described-by="describedBy"
        :invalid="invalid"
        :label-id="label ? labelId : undefined"
      />
      <p v-if="hint && !error" :id="hintId" class="text-xs text-fg-subtle">
        {{ hint }}
      </p>
      <p v-if="error" :id="errorId" class="text-xs font-medium text-danger" role="alert">
        {{ error }}
      </p>
    </div>
  </div>
</template>
