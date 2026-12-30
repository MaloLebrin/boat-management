<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminAiUsageFeatures from '~/components/admin/ai_usage/AdminAiUsageFeatures.vue'
import AdminAiUsageHistory from '~/components/admin/ai_usage/AdminAiUsageHistory.vue'
import AdminAiUsageMonthSelect from '~/components/admin/ai_usage/AdminAiUsageMonthSelect.vue'
import AdminAiUsageOrganizationsTable from '~/components/admin/ai_usage/AdminAiUsageOrganizationsTable.vue'
import AdminAiUsagePublic from '~/components/admin/ai_usage/AdminAiUsagePublic.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_AI_USAGE_PATH } from '#shared/constants/admin'
import type { AdminAiUsageIndexProps } from '#shared/types/admin'

/** Consommation IA : organisations, surfaces publiques et évolution (#1126). */
const props = defineProps<AdminAiUsageIndexProps>()

const { t } = useT()
const { formatMonthYear } = useDateFormat()
const { formatNumber } = useNumberFormat()

function onPageChange(page: number) {
  visitList(ADMIN_AI_USAGE_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.aiUsage.title')" />
  <AdminShell>
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <BaseHeading level="1">{{ t('admin.aiUsage.title') }}</BaseHeading>
        <p class="mt-1 text-sm text-fg-muted" data-testid="admin-ai-usage-total">
          {{
            t('admin.aiUsage.total', {
              month: formatMonthYear(`${filters.month}-01`),
              tokens: formatNumber(organizationTokens),
            })
          }}
        </p>
        <p
          v-if="organizationByokTokens > 0"
          class="text-sm text-fg-muted"
          data-testid="admin-ai-usage-total-byok"
        >
          {{ t('admin.aiUsage.totalByok', { tokens: formatNumber(organizationByokTokens) }) }}
        </p>
      </div>
      <AdminAiUsageMonthSelect :month="filters.month" :months="months" />
    </header>

    <section class="space-y-3">
      <h2 class="font-semibold text-fg">{{ t('admin.aiUsage.organizationsTitle') }}</h2>
      <BaseEmptyState v-if="organizations.data.length === 0" :title="t('admin.aiUsage.empty')" />
      <template v-else>
        <AdminAiUsageOrganizationsTable :organizations="organizations.data" />
        <BasePagination
          v-if="organizations.meta.lastPage > 1"
          :page="organizations.meta.currentPage"
          :page-count="organizations.meta.lastPage"
          @update:page="onPageChange"
        />
      </template>
    </section>

    <AdminAiUsageFeatures :features="features" />

    <div class="grid gap-6 lg:grid-cols-2">
      <AdminAiUsagePublic :usage="props.public" />
      <AdminAiUsageHistory :history="history" />
    </div>
  </AdminShell>
</template>
