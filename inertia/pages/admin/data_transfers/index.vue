<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminDataTransfersOverview from '~/components/admin/data_transfers/AdminDataTransfersOverview.vue'
import AdminDataTransfersTable from '~/components/admin/data_transfers/AdminDataTransfersTable.vue'
import AdminDataTransfersToolbar from '~/components/admin/data_transfers/AdminDataTransfersToolbar.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_DATA_TRANSFERS_PATH } from '#shared/constants/admin'
import {
  CSV_IMPORT_ASYNC_THRESHOLD,
  CSV_IMPORT_FAILED_RETENTION_DAYS,
} from '#shared/constants/csv_import'
import { EXPORT_ASYNC_THRESHOLD, EXPORT_RETENTION_DAYS } from '#shared/constants/exports'
import type { AdminDataTransfersIndexProps } from '#shared/types/admin'

/** Imports CSV et exports en arrière-plan, et leur relance (#1365). */
const props = defineProps<AdminDataTransfersIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

/** Ce que la liste ne montre pas : le support ne doit pas le déduire d'une absence. */
const scope = computed(() =>
  props.filters.kind === 'import'
    ? t('admin.dataTransfers.scope.import', {
        rows: formatNumber(CSV_IMPORT_ASYNC_THRESHOLD),
        days: String(CSV_IMPORT_FAILED_RETENTION_DAYS),
      })
    : t('admin.dataTransfers.scope.export', {
        rows: formatNumber(EXPORT_ASYNC_THRESHOLD),
        days: String(EXPORT_RETENTION_DAYS),
      })
)

function onPageChange(page: number) {
  visitList(ADMIN_DATA_TRANSFERS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.dataTransfers.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.dataTransfers.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted">
        {{ t('admin.dataTransfers.intro', { minutes: String(stalledMinutes) }) }}
      </p>
    </header>

    <AdminDataTransfersOverview :summary="summary" />

    <AdminDataTransfersToolbar :filters="filters" />

    <div>
      <p class="text-sm text-fg-muted" data-testid="admin-data-transfers-count">
        {{
          t(`admin.dataTransfers.count.${filters.kind}`, {
            count: String(transfers.meta.total),
            formatted: formatNumber(transfers.meta.total),
          })
        }}
      </p>
      <p class="mt-1 text-xs text-fg-subtle" data-testid="admin-data-transfers-scope">
        {{ scope }}
      </p>
    </div>

    <BaseEmptyState
      v-if="transfers.data.length === 0"
      :title="t(`admin.dataTransfers.empty.${filters.kind}`)"
    />
    <template v-else>
      <AdminDataTransfersTable :kind="filters.kind" :transfers="transfers.data" />
      <BasePagination
        v-if="transfers.meta.lastPage > 1"
        :page="transfers.meta.currentPage"
        :page-count="transfers.meta.lastPage"
        @update:page="onPageChange"
      />
    </template>
  </AdminShell>
</template>
