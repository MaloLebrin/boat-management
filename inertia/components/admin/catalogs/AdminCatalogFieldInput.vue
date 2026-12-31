<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseCheckbox from '~/components/base/BaseCheckbox.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import BaseTextarea from '~/components/base/BaseTextarea.vue'
import BaseToggle from '~/components/base/BaseToggle.vue'
import { useAdminCatalogLabels } from '~/composables/use_admin_catalog_labels'
import { useT } from '~/composables/use_t'
import type { AdminCatalogField, AdminCatalogValue } from '#shared/types/admin_catalog'
import { getFieldError, type FormErrors } from '~/utils/form_errors'

/** Champ d'un référentiel, rendu selon son type (#1362). */
const props = defineProps<{
  field: AdminCatalogField
  modelValue: AdminCatalogValue
  errors: FormErrors
  countryOptions: Array<{ value: string; label: string }>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: AdminCatalogValue): void
}>()

const { t } = useT()
const { optionLabel } = useAdminCatalogLabels()

const NUMERIC = ['year', 'integer', 'decimal']

const id = computed(() => `admin-catalog-${props.field.name}`)
const label = computed(() => t(`admin.catalogs.fields.${props.field.name}`))
const selected = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []))
const text = computed(() => (props.modelValue === null ? '' : String(props.modelValue)))
const numeric = computed(() => NUMERIC.includes(props.field.type))
const error = computed(() => getFieldError(props.errors, props.field.name))

const options = computed(() =>
  props.field.type === 'country'
    ? props.countryOptions
    : (props.field.options ?? []).map((value) => ({
        value,
        label: optionLabel(props.field, value),
      }))
)

/** Un alias par ligne ; le brouillon garde les lignes vides pendant la saisie. */
const aliasesDraft = ref(selected.value.join('\n'))

function onAliases(value: string) {
  aliasesDraft.value = value
  emit(
    'update:modelValue',
    value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  )
}

function onText(value: string) {
  if (value.trim() === '') emit('update:modelValue', null)
  // Une saisie invalide part telle quelle : le serveur répond par l'erreur du champ.
  else emit('update:modelValue', numeric.value && Number.isFinite(+value) ? +value : value)
}

function onCheck(value: string, checked: boolean) {
  const others = selected.value.filter((item) => item !== value)
  emit('update:modelValue', checked ? [...others, value] : others)
}
</script>

<template>
  <BaseToggle
    v-if="field.type === 'boolean'"
    :id="id"
    :model-value="modelValue === true"
    :hint="t('admin.catalogs.form.activeHint')"
    @update:model-value="emit('update:modelValue', $event)"
  >
    {{ label }}
  </BaseToggle>
  <fieldset v-else-if="field.type === 'multiselect'">
    <legend class="mb-2 text-sm font-medium text-fg">{{ label }}</legend>
    <div class="grid gap-2 sm:grid-cols-2">
      <BaseCheckbox
        v-for="option in options"
        :id="`${id}-${option.value}`"
        :key="option.value"
        :model-value="selected.includes(option.value)"
        @update:model-value="onCheck(option.value, $event)"
      >
        {{ option.label }}
      </BaseCheckbox>
    </div>
    <p v-if="error" class="mt-1 text-sm text-danger" role="alert">{{ error }}</p>
  </fieldset>
  <BaseSelect
    v-else-if="field.type === 'select' || field.type === 'country'"
    :id="id"
    :label="label"
    :model-value="text"
    :options="options"
    :allow-empty="!field.required"
    :required="field.required"
    :error="error"
    @update:model-value="emit('update:modelValue', $event === '' ? null : $event)"
  />
  <BaseTextarea
    v-else-if="field.type === 'aliases'"
    :id="id"
    :label="label"
    :hint="t('admin.catalogs.form.aliasesHint')"
    :model-value="aliasesDraft"
    :error="error"
    @update:model-value="onAliases"
  />
  <BaseInput
    v-else
    :id="id"
    :label="label"
    :type="field.type === 'date' ? 'date' : 'text'"
    :inputmode="numeric ? 'decimal' : undefined"
    :model-value="text"
    :maxlength="field.maxLength"
    :required="field.required"
    :error="error"
    @update:model-value="onText"
  />
</template>
