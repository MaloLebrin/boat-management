<script setup lang="ts">
import BaseField from '~/components/base/BaseField.vue'
import { computed } from 'vue'
import { getFieldError, nameToErrorKey, type FormErrors } from '~/utils/form_errors'

const props = withDefaults(
  defineProps<{
    label?: string
    hint?: string
    error?: string
    errors?: FormErrors
    errorKey?: string
    id?: string
    name?: string
    rows?: number
    placeholder?: string
    modelValue?: string
    disabled?: boolean
    maxlength?: number
    required?: boolean
    compact?: boolean
  }>(),
  {
    rows: 4,
    modelValue: '',
    disabled: false,
    compact: false,
  }
)

defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const resolvedError = computed(() => {
  if (props.error) return props.error
  const key = props.errorKey ?? nameToErrorKey(props.name ?? '')
  return getFieldError(props.errors, key)
})
</script>

<template>
  <BaseField
    control="single"
    v-slot="{ controlId, describedBy, invalid }"
    :label="label"
    :hint="hint"
    :error="resolvedError"
    :html-for="id"
  >
    <textarea
      :id="controlId"
      :name="name"
      :rows="rows"
      :placeholder="placeholder"
      :disabled="disabled"
      :maxlength="maxlength"
      :required="required"
      :value="modelValue"
      :data-invalid="invalid ? 'true' : undefined"
      :aria-invalid="invalid ? 'true' : undefined"
      :aria-describedby="describedBy"
      :class="[
        'w-full resize-none rounded-(--radius-control) border border-border text-sm text-fg shadow-sm placeholder:text-fg-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 data-[invalid=true]:border-danger transition-shadow duration-(--motion-fast) ease-premium',
        compact ? 'bg-surface px-2 py-1.5' : 'bg-surface-elevated px-3 py-2',
      ]"
      @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
  </BaseField>
</template>
