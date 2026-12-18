<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useListFilters, visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_SUBSCRIPTIONS_PATH } from '#shared/constants/admin'
import type {
  AdminPaidPlan,
  AdminSubscriptionFilters,
  AdminSubscriptionFlag,
} from '#shared/types/admin'
import type { BillingInterval, SubscriptionStatus } from '#shared/types/billing'

/** Recherche et filtres de la liste `/admin/subscriptions` (#1155). */
const props = defineProps<{
  filters: AdminSubscriptionFilters
}>()

const { t } = useT()

const { qDraft, update, onSearchInput } = useListFilters<AdminSubscriptionFilters>({
  filters: () => props.filters,
  apply: (next) =>
    visitList(ADMIN_SUBSCRIPTIONS_PATH, {
      q: next.q,
      status: next.status,
      plan: next.plan,
      interval: next.interval,
      flag: next.flag,
      page: next.page,
    }),
})

const STATUSES: SubscriptionStatus[] = [
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'incomplete',
  'paused',
  'canceled',
  'incomplete_expired',
]

const statusOptions = computed(() =>
  STATUSES.map((status) => ({
    label: t(`settings.billing.subscription.status.${status}`),
    value: status,
  }))
)

const planOptions = computed(() =>
  (['pro', 'enterprise'] as const).map((plan) => ({
    label: t(`settings.billing.planName.${plan}`),
    value: plan,
  }))
)

const intervalOptions = computed(() =>
  (['month', 'year'] as const).map((interval) => ({
    label: t(`admin.subscriptions.interval.${interval}`),
    value: interval,
  }))
)

const flagOptions = computed(() =>
  (['free_period', 'no_payment_method', 'cancel_scheduled'] as const).map((flag) => ({
    label: t(`admin.subscriptions.filters.flags.${flag}`),
    value: flag,
  }))
)

function onStatusChange(value: string | number) {
  update({ status: String(value) as SubscriptionStatus | '', page: 1 })
}

function onPlanChange(value: string | number) {
  update({ plan: String(value) as AdminPaidPlan | '', page: 1 })
}

function onIntervalChange(value: string | number) {
  update({ interval: String(value) as BillingInterval | '', page: 1 })
}

function onFlagChange(value: string | number) {
  update({ flag: String(value) as AdminSubscriptionFlag, page: 1 })
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-12 md:items-end" data-testid="admin-subscriptions-toolbar">
    <div class="md:col-span-4">
      <BaseInput
        :model-value="qDraft"
        :label="t('admin.subscriptions.filters.search')"
        :placeholder="t('admin.subscriptions.filters.searchPlaceholder')"
        inputmode="search"
        @update:model-value="onSearchInput"
      />
    </div>
    <div class="md:col-span-2">
      <BaseSelect
        :label="t('admin.subscriptions.filters.status')"
        :model-value="filters.status"
        :options="statusOptions"
        allow-empty
        :placeholder="t('admin.subscriptions.filters.all')"
        @update:model-value="onStatusChange"
      />
    </div>
    <div class="md:col-span-2">
      <BaseSelect
        :label="t('admin.subscriptions.filters.plan')"
        :model-value="filters.plan"
        :options="planOptions"
        allow-empty
        :placeholder="t('admin.subscriptions.filters.all')"
        @update:model-value="onPlanChange"
      />
    </div>
    <div class="md:col-span-2">
      <BaseSelect
        :label="t('admin.subscriptions.filters.interval')"
        :model-value="filters.interval"
        :options="intervalOptions"
        allow-empty
        :placeholder="t('admin.subscriptions.filters.all')"
        @update:model-value="onIntervalChange"
      />
    </div>
    <div class="md:col-span-2">
      <BaseSelect
        :label="t('admin.subscriptions.filters.flag')"
        :model-value="filters.flag"
        :options="flagOptions"
        allow-empty
        :placeholder="t('admin.subscriptions.filters.all')"
        @update:model-value="onFlagChange"
      />
    </div>
  </div>
</template>
