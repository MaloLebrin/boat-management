<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_SIMULATOR_LEADS_PATH } from '#shared/constants/admin'
import { APP_LOCALES } from '#shared/helpers/locale_path'
import {
  ADMIN_SIMULATOR_LEAD_CONSENTS,
  ADMIN_SIMULATOR_LEAD_CONVERSIONS,
  ADMIN_SIMULATOR_LEAD_PERIODS,
  type AdminSimulatorLeadFilters,
} from '#shared/types/admin'
import { SIMULATOR_BOAT_TYPES } from '#shared/types/simulator'

/** Recherche et filtres de la liste `/admin/simulator-leads` (#1335). */
const props = defineProps<{
  filters: AdminSimulatorLeadFilters
  recentDays: number
}>()

const { t } = useT()

const { qDraft, update, onSearchInput } = useListFilters<AdminSimulatorLeadFilters>({
  filters: () => props.filters,
  apply: (next) => visitList(ADMIN_SIMULATOR_LEADS_PATH, { ...next }),
})

type SelectKey = Exclude<keyof AdminSimulatorLeadFilters, 'q' | 'page'>

const selects = computed(() => {
  const options = (values: readonly string[], label: (value: string) => string) =>
    values.map((value) => ({ value, label: label(value) }))
  const list: {
    key: SelectKey
    all: string
    options: { value: string; label: string }[]
  }[] = [
    {
      key: 'period',
      all: 'allPeriods',
      options: options(ADMIN_SIMULATOR_LEAD_PERIODS, (value) =>
        t(`admin.simulatorLeads.periods.${value}`, { days: String(props.recentDays) })
      ),
    },
    {
      key: 'boatType',
      all: 'allBoatTypes',
      options: options(SIMULATOR_BOAT_TYPES, (value) => t(`boats.options.propulsion.${value}`)),
    },
    {
      key: 'locale',
      all: 'allLocales',
      options: options(APP_LOCALES, (value) => t(`admin.simulatorLeads.locales.${value}`)),
    },
    {
      key: 'conversion',
      all: 'allConversions',
      options: options(ADMIN_SIMULATOR_LEAD_CONVERSIONS, (value) =>
        t(`admin.simulatorLeads.conversions.${value}`)
      ),
    },
    {
      key: 'consent',
      all: 'allConsents',
      options: options(ADMIN_SIMULATOR_LEAD_CONSENTS, (value) =>
        t(`admin.simulatorLeads.consents.${value}`)
      ),
    },
  ]
  return list
})

function onSelect(key: SelectKey, value: string | number) {
  update({ [key]: String(value), page: 1 } as Partial<AdminSimulatorLeadFilters>)
}
</script>

<template>
  <div
    class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:items-end"
    data-testid="admin-simulator-leads-toolbar"
  >
    <BaseInput
      :model-value="qDraft"
      :label="t('admin.simulatorLeads.filters.search')"
      :placeholder="t('admin.simulatorLeads.filters.searchPlaceholder')"
      inputmode="search"
      @update:model-value="onSearchInput"
    />
    <BaseSelect
      v-for="select in selects"
      :id="`admin-simulator-leads-${select.key}`"
      :key="select.key"
      :label="t(`admin.simulatorLeads.filters.${select.key}`)"
      :model-value="filters[select.key]"
      :options="select.options"
      allow-empty
      :placeholder="t(`admin.simulatorLeads.filters.${select.all}`)"
      @update:model-value="onSelect(select.key, $event)"
    />
  </div>
</template>
