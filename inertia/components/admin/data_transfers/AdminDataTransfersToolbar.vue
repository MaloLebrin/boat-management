<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSegmentedControl from '~/components/base/BaseSegmentedControl.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_DATA_TRANSFERS_PATH } from '#shared/constants/admin'
import {
  ADMIN_DATA_TRANSFER_KINDS,
  ADMIN_DATA_TRANSFER_STATES,
  type AdminDataTransferFilters,
  type AdminDataTransferKind,
} from '#shared/types/admin'

/** Imports ou exports, recherche et état (#1365). */
const props = defineProps<{
  filters: AdminDataTransferFilters
}>()

const { t } = useT()

const { qDraft, update, onSearchInput } = useListFilters<AdminDataTransferFilters>({
  filters: () => props.filters,
  apply: (next) => visitList(ADMIN_DATA_TRANSFERS_PATH, { ...next }),
})

const kinds = computed(() =>
  ADMIN_DATA_TRANSFER_KINDS.map((kind) => ({
    value: kind,
    label: t(`admin.dataTransfers.kinds.${kind}`),
  }))
)
const states = computed(() =>
  ADMIN_DATA_TRANSFER_STATES[props.filters.kind].map((state) => ({
    value: state,
    label: t(`admin.dataTransfers.states.${state}`),
  }))
)

/** Les deux natures n'ont pas les mêmes états : en changer remet le filtre à zéro. */
function onKind(value: string | number) {
  update({ kind: value as AdminDataTransferKind, state: '', page: 1 })
}

function onState(value: string | number) {
  update({ state: value as AdminDataTransferFilters['state'], page: 1 })
}
</script>

<template>
  <div class="space-y-3" data-testid="admin-data-transfers-toolbar">
    <BaseSegmentedControl
      :model-value="filters.kind"
      :options="kinds"
      @update:model-value="onKind"
    />
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
      <BaseInput
        :model-value="qDraft"
        :label="t('admin.dataTransfers.filters.search')"
        :placeholder="t('admin.dataTransfers.filters.searchPlaceholder')"
        inputmode="search"
        @update:model-value="onSearchInput"
      />
      <BaseSelect
        id="admin-data-transfers-state"
        :label="t('admin.dataTransfers.filters.state')"
        :model-value="filters.state"
        :options="states"
        allow-empty
        :placeholder="t('admin.dataTransfers.filters.allStates')"
        @update:model-value="onState"
      />
    </div>
  </div>
</template>
