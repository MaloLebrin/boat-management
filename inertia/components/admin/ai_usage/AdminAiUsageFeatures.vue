<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminAiUsageFeatureRow } from '#shared/types/admin'

/**
 * Tokens des organisations par feature IA sur le mois (#1346) : ce que chacune
 * coûte à la plateforme, et sa part du total.
 */
const props = defineProps<{
  features: AdminAiUsageFeatureRow[]
}>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

const total = computed(() => props.features.reduce((sum, row) => sum + row.tokensUsed, 0))

function share(row: AdminAiUsageFeatureRow): string {
  if (total.value === 0) return '—'
  return formatNumber(row.tokensUsed / total.value, { style: 'percent', maximumFractionDigits: 0 })
}
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.aiUsage.features.title') }}</h2>
    </template>
    <BaseEmptyState v-if="features.length === 0" :title="t('admin.aiUsage.empty')" />
    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-sm" data-testid="admin-ai-usage-features">
        <thead class="border-b border-border text-xs text-fg-muted uppercase">
          <tr>
            <th scope="col" class="py-2 pr-4">{{ t('admin.aiUsage.features.feature') }}</th>
            <th scope="col" class="py-2 pr-4 text-right">
              {{ t('admin.aiUsage.columns.tokens') }}
            </th>
            <th scope="col" class="py-2 pr-4 text-right">
              {{ t('admin.aiUsage.features.share') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="row in features" :key="row.feature">
            <td class="py-2 pr-4 text-fg">
              {{ t(`admin.aiUsage.features.names.${row.feature}`) }}
            </td>
            <td class="py-2 pr-4 text-right tabular-nums">
              {{ formatNumber(row.tokensUsed) }}
              <span v-if="row.byokTokensUsed > 0" class="block text-xs text-fg-muted">
                {{ t('admin.aiUsage.byokTokens', { count: formatNumber(row.byokTokensUsed) }) }}
              </span>
            </td>
            <td class="py-2 pr-4 text-right tabular-nums">{{ share(row) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="mt-3 text-xs text-fg-subtle">{{ t('admin.aiUsage.features.note') }}</p>
  </BaseCard>
</template>
