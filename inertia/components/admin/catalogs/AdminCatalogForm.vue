<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminCatalogFieldInput from '~/components/admin/catalogs/AdminCatalogFieldInput.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseFormErrorSummary from '~/components/base/BaseFormErrorSummary.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useT } from '~/composables/use_t'
import {
  ADMIN_CATALOG_FIELDS,
  ADMIN_CATALOG_PARENT_KINDS,
  ADMIN_CATALOGS_PATH,
} from '#shared/constants/admin_catalog'
import type {
  AdminCatalogField,
  AdminCatalogFormProps,
  AdminCatalogValue,
  AdminCatalogValues,
} from '#shared/types/admin_catalog'
import type { FormErrors } from '~/utils/form_errors'

/** Formulaire d'une entrée de référentiel, dérivé de `ADMIN_CATALOG_FIELDS` (#1362). */
const props = defineProps<AdminCatalogFormProps>()

const { t } = useT()

const fields = computed(() =>
  ADMIN_CATALOG_FIELDS[props.kind].filter((field) => !props.entry || !field.createOnly)
)
const needsParent = computed(() => !props.entry && Boolean(ADMIN_CATALOG_PARENT_KINDS[props.kind]))
const parentOptions = computed(() =>
  props.parents.map((parent) => ({ value: parent.id, label: parent.label }))
)
function emptyValue(field: AdminCatalogField): AdminCatalogValue {
  if (field.type === 'multiselect' || field.type === 'aliases') return []
  return field.type === 'boolean' ? true : null
}

const form = useForm<{ parentId: number | null; values: AdminCatalogValues }>({
  parentId: props.parentId,
  values: Object.fromEntries(
    fields.value.map((field) => [field.name, props.entry?.values[field.name] ?? emptyValue(field)])
  ),
})
const errors = computed(() => form.errors as FormErrors)
const renderedFields = computed(() => ['parentId', ...fields.value.map((field) => field.name)])

function setValue(name: string, value: AdminCatalogValue) {
  form.values = { ...form.values, [name]: value }
}

function submit() {
  const path = `${ADMIN_CATALOGS_PATH}/${props.kind}`
  form.transform(({ parentId, values }) => (needsParent.value ? { ...values, parentId } : values))
  if (props.entry) form.put(`${path}/${props.entry.id}`, { preserveScroll: true })
  else form.post(path, { preserveScroll: true })
}
</script>

<template>
  <form
    class="flex flex-col gap-4"
    data-testid="admin-catalog-form"
    novalidate
    @submit.prevent="submit"
  >
    <BaseFormErrorSummary
      :errors="errors"
      :handled-keys="renderedFields"
      :title="t('admin.catalogs.form.errorSummary')"
    />
    <BaseSelect
      v-if="needsParent"
      id="admin-catalog-parentId"
      :label="t(`admin.catalogs.parents.${kind}`)"
      :model-value="form.parentId ?? ''"
      :options="parentOptions"
      :errors="errors"
      error-key="parentId"
      required
      @update:model-value="form.parentId = $event === '' ? null : Number($event)"
    />
    <AdminCatalogFieldInput
      v-for="field in fields"
      :key="field.name"
      :field="field"
      :model-value="form.values[field.name] ?? null"
      :errors="errors"
      :country-options="countryOptions"
      @update:model-value="setValue(field.name, $event)"
    />
    <div class="flex justify-end">
      <BaseButton
        type="submit"
        variant="primary"
        :disabled="form.processing"
        data-testid="admin-catalog-submit"
      >
        {{ t(entry ? 'admin.catalogs.form.save' : 'admin.catalogs.form.create') }}
      </BaseButton>
    </div>
  </form>
</template>
