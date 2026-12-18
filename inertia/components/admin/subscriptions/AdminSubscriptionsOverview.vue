<script setup lang="ts">
import { computed } from 'vue'
import BaseStatCard from '~/components/base/BaseStatCard.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminSubscriptionsOverview } from '#shared/types/admin'
import type { SubscriptionStatus } from '#shared/types/billing'

/**
 * Indicateurs de l'écran Abonnements (#1155) : MRR estimé d'après le barème,
 * statuts qui comptent, résiliations programmées, puis la répartition par plan
 * et par périodicité.
 */
const props = defineProps<{
  overview: AdminSubscriptionsOverview
}>()

const { t } = useT()
const { formatNumber, formatCurrency } = useNumberFormat()

/** Le back-office n'a pas de devise d'organisation : le barème est en euros. */
function euros(cents: number): string {
  return formatCurrency(cents / 100, { currency: 'EUR' })
}

interface Card {
  key: string
  label: string
  value: string
  delta?: string
  tone?: 'neutral' | 'warning'
}

const cards = computed<Card[]>(() => {
  const { byStatus, mrr, cancelScheduled } = props.overview
  return [
    {
      key: 'mrr',
      label: t('admin.subscriptions.overview.mrr'),
      value: euros(mrr.estimatedCents),
      delta: t('admin.subscriptions.overview.mrrHint', {
        count: String(mrr.countedSubscriptions),
        formatted: formatNumber(mrr.countedSubscriptions),
      }),
    },
    {
      key: 'active',
      label: t('settings.billing.subscription.status.active'),
      value: formatNumber(byStatus.active),
    },
    {
      key: 'trialing',
      label: t('settings.billing.subscription.status.trialing'),
      value: formatNumber(byStatus.trialing),
    },
    {
      key: 'pastDue',
      label: t('settings.billing.subscription.status.past_due'),
      value: formatNumber(byStatus.past_due),
      tone: byStatus.past_due > 0 ? 'warning' : 'neutral',
    },
    {
      key: 'cancelScheduled',
      label: t('admin.subscriptions.overview.cancelScheduled'),
      value: formatNumber(cancelScheduled.count),
      delta:
        cancelScheduled.estimatedCents > 0
          ? t('admin.subscriptions.overview.cancelScheduledMrr', {
              amount: euros(cancelScheduled.estimatedCents),
            })
          : undefined,
    },
    {
      key: 'incomplete',
      label: t('settings.billing.subscription.status.incomplete'),
      value: formatNumber(byStatus.incomplete),
      tone: byStatus.incomplete > 0 ? 'warning' : 'neutral',
    },
  ]
})

/** Statuts rares, résumés sous les tuiles quand ils existent. */
const OTHER_STATUSES: SubscriptionStatus[] = ['unpaid', 'paused', 'canceled', 'incomplete_expired']

const otherStatuses = computed(() =>
  OTHER_STATUSES.filter((status) => props.overview.byStatus[status] > 0).map((status) => ({
    status,
    count: formatNumber(props.overview.byStatus[status]),
  }))
)
</script>

<template>
  <section class="space-y-3" :aria-label="t('admin.subscriptions.overview.label')">
    <div
      class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
      data-testid="admin-subscriptions-stats"
    >
      <BaseStatCard
        v-for="card in cards"
        :key="card.key"
        :label="card.label"
        :value="card.value"
        :delta="card.delta"
        :tone="card.tone ?? 'neutral'"
        :data-testid="`admin-subscriptions-stat-${card.key}`"
      />
    </div>

    <p class="text-xs text-fg-subtle">{{ t('admin.subscriptions.overview.mrrDisclaimer') }}</p>
    <p
      v-if="overview.mrr.offCatalogCount > 0"
      class="text-sm text-warning"
      data-testid="admin-subscriptions-off-catalog"
    >
      {{
        t('admin.subscriptions.overview.offCatalog', {
          count: String(overview.mrr.offCatalogCount),
          formatted: formatNumber(overview.mrr.offCatalogCount),
        })
      }}
    </p>

    <dl
      class="flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted"
      data-testid="admin-subscriptions-breakdown"
    >
      <div class="flex gap-1">
        <dt>{{ t('settings.billing.planName.pro') }}</dt>
        <dd class="font-medium text-fg tabular-nums">{{ formatNumber(overview.byPlan.pro) }}</dd>
      </div>
      <div class="flex gap-1">
        <dt>{{ t('settings.billing.planName.enterprise') }}</dt>
        <dd class="font-medium text-fg tabular-nums">
          {{ formatNumber(overview.byPlan.enterprise) }}
        </dd>
      </div>
      <div class="flex gap-1">
        <dt>{{ t('admin.subscriptions.interval.month') }}</dt>
        <dd class="font-medium text-fg tabular-nums">
          {{ formatNumber(overview.byInterval.month) }}
        </dd>
      </div>
      <div class="flex gap-1">
        <dt>{{ t('admin.subscriptions.interval.year') }}</dt>
        <dd class="font-medium text-fg tabular-nums">
          {{ formatNumber(overview.byInterval.year) }}
        </dd>
      </div>
      <div v-for="other in otherStatuses" :key="other.status" class="flex gap-1">
        <dt>{{ t(`settings.billing.subscription.status.${other.status}`) }}</dt>
        <dd class="font-medium text-fg tabular-nums">{{ other.count }}</dd>
      </div>
    </dl>
  </section>
</template>
