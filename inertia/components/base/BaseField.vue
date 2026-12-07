<script setup lang="ts">
import { computed, inject, provide, useId } from 'vue'
import { describedByIds, FIELD_ARIA_KEY } from '~/utils/field_aria'

const props = defineProps<{
  label?: string
  hint?: string
  error?: string
  htmlFor?: string
}>()

/** Champ englobant, s'il y en a un : son aide / son erreur décrivent aussi ce contrôle. */
const parentField = inject(FIELD_ARIA_KEY, null)

/**
 * Ids de l'aide et de l'erreur (#959) : dérivés de l'id du contrôle quand il
 * est connu, sinon de `useId()` — stable entre le rendu serveur et
 * l'hydratation. Un champ imbriqué qui vise le même contrôle que son parent
 * (`<BaseField html-for="x"><BaseInput id="x" /></BaseField>`) retombe sur
 * `useId()` : deux blocs ne doivent pas partager un id.
 */
const uid = useId()
const baseId = computed(() =>
  props.htmlFor && props.htmlFor !== parentField?.baseId.value ? props.htmlFor : uid
)
const labelId = computed(() => `${baseId.value}-label`)
const hintId = computed(() => `${baseId.value}-hint`)
const errorId = computed(() => `${baseId.value}-error`)

const invalid = computed(() => Boolean(props.error) || Boolean(parentField?.invalid.value))
const describedBy = computed(() => {
  let own: string | undefined
  if (props.error) own = errorId.value
  else if (props.hint) own = hintId.value
  return describedByIds(own, parentField?.describedBy.value)
})

provide(FIELD_ARIA_KEY, { baseId, describedBy, invalid })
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
