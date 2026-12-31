<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import {
  ADMIN_CATALOG_FIELDS,
  ADMIN_CATALOGS_PATH,
  isSharedCatalogKind,
} from '#shared/constants/admin_catalog'
import {
  ADMIN_CATALOG_STATES,
  type AdminCatalogFilters,
  type AdminCatalogKind,
  type AdminCatalogOption,
} from '#shared/types/admin_catalog'

/** Recherche et filtres d'un référentiel (#1362). */
const props = defineProps<{
  kind: AdminCatalogKind
  filters: AdminCatalogFilters
  parents: AdminCatalogOption[]
}>()

const { t } = useT()

const { qDraft, update, onSearchInput } = useListFilters<AdminCatalogFilters>({
  filters: () => props.filters,
  apply: (next) => visitList(`${ADMIN_CATALOGS_PATH}/${props.kind}`, { ...next }),
})

const parentOptions = computed(() =>
  props.parents.map((parent) => ({ value: parent.id, label: parent.label }))
)

/** Seule une marque se désactive ; un port ne se corrige pas ici. */
const states = computed(() => {
  const { kind } = props
  if (!isSharedCatalogKind(kind)) return []
  const canBeInactive = ADMIN_CATALOG_FIELDS[kind].some((field) => field.name === 'isActive')
  return ADMIN_CATALOG_STATES.filter((state) => state !== 'inactive' || canBeInactive).map(
    (value) => ({ value, label: t(`admin.catalogs.states.${value}`) })
  )
})
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-3 sm:items-end" data-testid="admin-catalogs-toolbar">
    <BaseInput
      :model-value="qDraft"
      :label="t('admin.catalogs.filters.search')"
      :placeholder="t('admin.catalogs.filters.searchPlaceholder')"
      inputmode="search"
      @update:model-value="onSearchInput"
    />
    <BaseSelect
      v-if="parentOptions.length > 0"
      id="admin-catalogs-parent"
      :label="t(`admin.catalogs.parents.${kind}`)"
      :model-value="filters.parent ?? ''"
      :options="parentOptions"
      allow-empty
      :placeholder="t('admin.catalogs.filters.all')"
      @update:model-value="update({ parent: $event === '' ? null : Number($event), page: 1 })"
    />
    <BaseSelect
      v-if="states.length > 0"
      id="admin-catalogs-state"
      :label="t('admin.catalogs.filters.state')"
      :model-value="filters.state"
      :options="states"
      allow-empty
      :placeholder="t('admin.catalogs.filters.all')"
      @update:model-value="update({ state: $event as AdminCatalogFilters['state'], page: 1 })"
    />
  </div>
</template>
