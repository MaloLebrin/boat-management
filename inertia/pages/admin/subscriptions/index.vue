<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminStripeWebhookHealth from '~/components/admin/subscriptions/AdminStripeWebhookHealth.vue'
import AdminSubscriptionsOverview from '~/components/admin/subscriptions/AdminSubscriptionsOverview.vue'
import AdminSubscriptionsTable from '~/components/admin/subscriptions/AdminSubscriptionsTable.vue'
import AdminSubscriptionsToolbar from '~/components/admin/subscriptions/AdminSubscriptionsToolbar.vue'
import AdminSubscriptionsWatchlists from '~/components/admin/subscriptions/AdminSubscriptionsWatchlists.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_SUBSCRIPTIONS_PATH } from '#shared/constants/admin'
import type { AdminSubscriptionsIndexProps } from '#shared/types/admin'

/**
 * Abonnements Stripe, en lecture seule (#1155) : indicateurs et MRR estimé,
 * santé du webhook, listes de vigilance, puis la liste filtrable. Démo exclue.
 */
const props = defineProps<AdminSubscriptionsIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

function onPageChange(page: number) {
  visitList(ADMIN_SUBSCRIPTIONS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.subscriptions.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.subscriptions.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted">{{ t('admin.subscriptions.intro') }}</p>
    </header>

    <AdminStripeWebhookHealth
      :webhook="webhook"
      :stale-hours="webhookStaleHours"
      :window-days="webhookWindowDays"
    />

    <AdminSubscriptionsOverview :overview="overview" />

    <AdminSubscriptionsWatchlists
      :watchlists="watchlists"
      :free-period-watch-days="freePeriodWatchDays"
    />

    <section class="space-y-4" :aria-label="t('admin.subscriptions.list.label')">
      <div>
        <BaseHeading level="2">{{ t('admin.subscriptions.list.title') }}</BaseHeading>
        <p class="mt-1 text-sm text-fg-muted" data-testid="admin-subscriptions-count">
          {{
            t('admin.subscriptions.list.count', {
              count: String(subscriptions.meta.total),
              formatted: formatNumber(subscriptions.meta.total),
            })
          }}
        </p>
      </div>

      <AdminSubscriptionsToolbar :filters="filters" />

      <BaseEmptyState
        v-if="subscriptions.data.length === 0"
        :title="t('admin.subscriptions.list.empty')"
      />
      <template v-else>
        <AdminSubscriptionsTable :subscriptions="subscriptions.data" />
        <BasePagination
          v-if="subscriptions.meta.lastPage > 1"
          :page="subscriptions.meta.currentPage"
          :page-count="subscriptions.meta.lastPage"
          @update:page="onPageChange"
        />
      </template>
    </section>
  </AdminShell>
</template>
