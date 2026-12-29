<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminSimulatorLeadsOverview from '~/components/admin/simulator_leads/AdminSimulatorLeadsOverview.vue'
import AdminSimulatorLeadsTable from '~/components/admin/simulator_leads/AdminSimulatorLeadsTable.vue'
import AdminSimulatorLeadsToolbar from '~/components/admin/simulator_leads/AdminSimulatorLeadsToolbar.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import {
  ADMIN_SIMULATOR_LEADS_EXPORT_PATH,
  ADMIN_SIMULATOR_LEADS_PATH,
} from '#shared/constants/admin'
import type { AdminSimulatorLeadsIndexProps } from '#shared/types/admin'

/** Leads du simulateur public, en lecture seule, avec leur export CSV (#1335). */
const props = defineProps<AdminSimulatorLeadsIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

/** L'export reprend les filtres en cours, sans la page. */
const exportHref = computed(() => {
  const { page: _page, ...filters } = props.filters
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value !== '')
  ).toString()
  return query ? `${ADMIN_SIMULATOR_LEADS_EXPORT_PATH}?${query}` : ADMIN_SIMULATOR_LEADS_EXPORT_PATH
})

function onPageChange(page: number) {
  visitList(ADMIN_SIMULATOR_LEADS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.simulatorLeads.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.simulatorLeads.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted">{{ t('admin.simulatorLeads.intro') }}</p>
    </header>

    <AdminSimulatorLeadsOverview :overview="overview" :recent-days="recentDays" />

    <AdminSimulatorLeadsToolbar :filters="filters" :recent-days="recentDays" />

    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-fg-muted" data-testid="admin-simulator-leads-count">
        {{
          t('admin.simulatorLeads.count', {
            count: String(leads.meta.total),
            formatted: formatNumber(leads.meta.total),
          })
        }}
      </p>
      <BaseButton
        v-if="leads.meta.total > 0"
        variant="secondary"
        size="sm"
        :href="exportHref"
        external-href
        aria-describedby="admin-simulator-leads-export-hint"
        data-testid="admin-simulator-leads-export"
      >
        {{ t('admin.simulatorLeads.export') }}
      </BaseButton>
    </div>

    <BaseEmptyState v-if="leads.data.length === 0" :title="t('admin.simulatorLeads.empty')" />
    <template v-else>
      <AdminSimulatorLeadsTable :leads="leads.data" />
      <BasePagination
        v-if="leads.meta.lastPage > 1"
        :page="leads.meta.currentPage"
        :page-count="leads.meta.lastPage"
        @update:page="onPageChange"
      />
      <p id="admin-simulator-leads-export-hint" class="text-xs text-fg-subtle">
        {{ t('admin.simulatorLeads.exportHint') }}
      </p>
    </template>
  </AdminShell>
</template>
