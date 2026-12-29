<script setup lang="ts">
import { computed } from 'vue'
import BaseStatCard from '~/components/base/BaseStatCard.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminSimulatorLeadOverview } from '#shared/types/admin'

/** Indicateurs de tous les leads du simulateur, quels que soient les filtres (#1335). */
const props = defineProps<{
  overview: AdminSimulatorLeadOverview
  recentDays: number
}>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

const days = computed(() => String(props.recentDays))

const cards = computed(() => {
  const { total, newRecently, converted, existingCustomers, conversionRate, consented, shares } =
    props.overview
  return [
    {
      key: 'total',
      label: t('admin.simulatorLeads.overview.total'),
      value: formatNumber(total),
      delta: t('admin.simulatorLeads.overview.newRecently', {
        count: formatNumber(newRecently),
        days: days.value,
      }),
    },
    {
      key: 'converted',
      label: t('admin.simulatorLeads.overview.converted'),
      value: formatNumber(converted),
    },
    {
      key: 'conversionRate',
      label: t('admin.simulatorLeads.overview.conversionRate'),
      value:
        conversionRate === null
          ? t('admin.simulatorLeads.overview.noRate')
          : formatNumber(conversionRate, { style: 'percent', maximumFractionDigits: 1 }),
      delta:
        existingCustomers > 0
          ? t('admin.simulatorLeads.overview.conversionRateHint', {
              count: String(existingCustomers),
              formatted: formatNumber(existingCustomers),
            })
          : undefined,
    },
    {
      key: 'consented',
      label: t('admin.simulatorLeads.overview.consented'),
      value: formatNumber(consented),
    },
    {
      key: 'shares',
      label: t('admin.simulatorLeads.overview.sharesCreated', { days: days.value }),
      value: formatNumber(shares.createdRecently),
      delta: t('admin.simulatorLeads.overview.sharesActive', {
        count: String(shares.active),
        formatted: formatNumber(shares.active),
      }),
    },
  ]
})
</script>

<template>
  <section class="space-y-3" :aria-label="t('admin.simulatorLeads.overview.label')">
    <div
      class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5"
      data-testid="admin-simulator-leads-stats"
    >
      <BaseStatCard
        v-for="card in cards"
        :key="card.key"
        :label="card.label"
        :value="card.value"
        :delta="card.delta"
        :data-testid="`admin-simulator-leads-stat-${card.key}`"
      />
    </div>
    <p class="text-xs text-fg-subtle">{{ t('admin.simulatorLeads.overview.limits') }}</p>
  </section>
</template>
