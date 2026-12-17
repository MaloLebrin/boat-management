<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminAiUsageMonthTotal } from '#shared/types/admin'

/**
 * Évolution des tokens sur les derniers mois (#1126) : organisations et
 * surfaces publiques, barres proportionnelles au mois le plus chargé.
 */
const props = defineProps<{
  history: AdminAiUsageMonthTotal[]
}>()

const { t } = useT()
const { formatMonthYear } = useDateFormat()
const { formatNumber } = useNumberFormat()

const rows = computed(() => {
  const max = Math.max(1, ...props.history.map((m) => m.organizationTokens + m.publicTokens))
  return props.history.map((m) => ({
    ...m,
    total: m.organizationTokens + m.publicTokens,
    organizationWidth: (m.organizationTokens / max) * 100,
    publicWidth: (m.publicTokens / max) * 100,
  }))
})
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.aiUsage.history.title') }}</h2>
    </template>
    <ul class="space-y-3" data-testid="admin-ai-usage-history">
      <li v-for="row in rows" :key="row.month">
        <div class="flex items-baseline justify-between gap-3 text-sm">
          <span class="font-medium text-fg">{{ formatMonthYear(`${row.month}-01`) }}</span>
          <span class="text-fg-muted tabular-nums">
            {{
              t('admin.aiUsage.history.detail', {
                total: formatNumber(row.total),
                organizations: formatNumber(row.organizationTokens),
                public: formatNumber(row.publicTokens),
              })
            }}
          </span>
        </div>
        <div class="mt-1.5 flex h-2 overflow-hidden rounded-full bg-surface-muted">
          <div class="h-full bg-brand" :style="{ width: `${row.organizationWidth}%` }" />
          <div class="h-full bg-accent" :style="{ width: `${row.publicWidth}%` }" />
        </div>
      </li>
    </ul>
    <p class="mt-4 flex flex-wrap gap-4 text-xs text-fg-muted">
      <span class="flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-brand" aria-hidden="true" />
        {{ t('admin.aiUsage.history.organizations') }}
      </span>
      <span class="flex items-center gap-1.5">
        <span class="size-2 rounded-full bg-accent" aria-hidden="true" />
        {{ t('admin.aiUsage.history.public') }}
      </span>
    </p>
  </BaseCard>
</template>
