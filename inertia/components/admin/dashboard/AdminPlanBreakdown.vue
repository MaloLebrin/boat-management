<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { PlanTier } from '#shared/types/plan'

/** Répartition des organisations par plan, tableau de bord `/admin` (#1121). */
const props = defineProps<{
  byPlan: Record<PlanTier, number>
  total: number
}>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

const PLANS: PlanTier[] = ['starter', 'pro', 'enterprise']

const rows = computed(() =>
  PLANS.map((plan) => {
    const count = props.byPlan[plan]
    const share = props.total > 0 ? Math.round((count / props.total) * 100) : 0
    return { plan, count, share }
  })
)
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.dashboard.plans.title') }}</h2>
    </template>
    <ul class="space-y-4" data-testid="admin-plan-breakdown">
      <li v-for="row in rows" :key="row.plan">
        <div class="flex items-baseline justify-between gap-3 text-sm">
          <span class="font-medium text-fg">{{ t(`settings.billing.planName.${row.plan}`) }}</span>
          <span class="text-fg-muted">
            {{ formatNumber(row.count) }} · {{ formatNumber(row.share) }} %
          </span>
        </div>
        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-muted">
          <div class="h-full rounded-full bg-brand" :style="{ width: `${row.share}%` }" />
        </div>
      </li>
    </ul>
  </BaseCard>
</template>
