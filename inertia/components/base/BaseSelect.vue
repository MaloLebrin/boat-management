<script setup lang="ts">
import BaseField from '~/components/base/BaseField.vue'
import { selectClass } from '~/utils/form_styles'
import { computed, onMounted, useTemplateRef } from 'vue'
import { getFieldError, nameToErrorKey, type FormErrors } from '~/utils/form_errors'
import { useT } from '~/composables/use_t'

const { t } = useT()

type OptionValue = string | number

const props = withDefaults(
  defineProps<{
    label?: string
    hint?: string
    error?: string
    errors?: FormErrors
    errorKey?: string
    id?: string
    name?: string
    modelValue?: OptionValue | ''
    disabled?: boolean
    required?: boolean
    placeholder?: string
    allowEmpty?: boolean
    options: ReadonlyArray<{ label: string; value: OptionValue }>
  }>(),
  {
    modelValue: '',
    disabled: false,
    allowEmpty: false,
  }
)

/**
 * Option choisie, écrite dans le HTML : `value` sur un `<select>` rendu par le
 * serveur est un attribut sans effet, et l'hydratation de Vue ne le reprend pas.
 * Sans `selected`, le navigateur garde la première option — et l'envoie (#1284).
 */
function isSelected(value: OptionValue | ''): boolean {
  return String(value) === String(props.modelValue ?? '')
}

const select = useTemplateRef<HTMLSelectElement>('select')

/**
 * Valeur enregistrée absente des options (ancienne valeur retirée d'une liste) :
 * aucune option n'est `selected`, le navigateur montre donc la première. On vide
 * le champ, comme au montage côté client, pour ne pas envoyer cette valeur. Une
 * autre option que cette première est un choix fait avant l'hydratation : gardé.
 */
onMounted(() => {
  if (!select.value) return
  const shown = Array.from(select.value.options)
  if (shown.some((option) => isSelected(option.value))) return
  const browserDefault = shown.findIndex((option) => !option.disabled)
  if (select.value.selectedIndex === browserDefault) select.value.selectedIndex = -1
})

defineEmits<{
  (e: 'update:modelValue', value: OptionValue | ''): void
}>()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('common.selectPlaceholder'))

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
    <div class="relative">
      <select
        :id="controlId"
        ref="select"
        :name="name"
        :disabled="disabled"
        :required="required"
        :value="modelValue"
        :data-invalid="invalid ? 'true' : undefined"
        :aria-invalid="invalid ? 'true' : undefined"
        :aria-describedby="describedBy"
        :class="[
          selectClass,
          'appearance-none pr-10 transition-shadow duration-(--motion-fast) ease-premium',
        ]"
        @change="
          $emit(
            'update:modelValue',
            ($event.target as HTMLSelectElement).value === ''
              ? ''
              : ($event.target as HTMLSelectElement).value
          )
        "
      >
        <option
          v-if="allowEmpty || modelValue === ''"
          value=""
          :disabled="!allowEmpty"
          :selected="isSelected('')"
        >
          {{ resolvedPlaceholder }}
        </option>
        <option
          v-for="opt in options"
          :key="String(opt.value)"
          :value="opt.value"
          :selected="isSelected(opt.value)"
        >
          {{ opt.label }}
        </option>
      </select>
      <svg
        class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fill-rule="evenodd"
          d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.936a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
          clip-rule="evenodd"
        />
      </svg>
    </div>
  </BaseField>
</template>
