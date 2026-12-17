<script setup lang="ts">
import BaseCard from '~/components/base/BaseCard.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { PUBLIC_AI_SURFACES } from '#shared/constants/public_ai_budget'
import type { AdminAiUsagePublic } from '#shared/types/admin'

/**
 * Usage des chats IA publics (diagnostic, recherche de pièce) sur le mois
 * (#1126) : totaux par surface, puis détail par jour.
 */
defineProps<{
  usage: AdminAiUsagePublic
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const { formatNumber } = useNumberFormat()
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.aiUsage.public.title') }}</h2>
    </template>
    <dl class="grid gap-4 sm:grid-cols-2" data-testid="admin-ai-usage-public-totals">
      <div
        v-for="surface in PUBLIC_AI_SURFACES"
        :key="surface"
        class="rounded-lg bg-surface-muted p-3"
      >
        <dt class="text-sm font-medium text-fg">
          {{ t(`admin.aiUsage.surfaces.${surface}`) }}
        </dt>
        <dd class="mt-1 text-sm text-fg-muted tabular-nums">
          {{
            t('admin.aiUsage.public.counters', {
              conversations: formatNumber(usage.totals[surface].conversations),
              tokens: formatNumber(usage.totals[surface].tokensUsed),
            })
          }}
        </dd>
      </div>
    </dl>

    <BaseEmptyState
      v-if="usage.days.length === 0"
      class="mt-4"
      :title="t('admin.aiUsage.public.empty')"
    />
    <div v-else class="mt-4 overflow-x-auto">
      <table class="w-full text-left text-sm" data-testid="admin-ai-usage-public-days">
        <thead class="border-b border-border text-xs text-fg-muted uppercase">
          <tr>
            <th scope="col" class="py-2 pr-4">{{ t('admin.aiUsage.public.day') }}</th>
            <th
              v-for="surface in PUBLIC_AI_SURFACES"
              :key="surface"
              scope="col"
              class="py-2 pr-4 text-right"
            >
              {{ t(`admin.aiUsage.surfaces.${surface}`) }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="day in usage.days" :key="day.day">
            <td class="py-2 pr-4 whitespace-nowrap text-fg-muted">{{ formatDate(day.day) }}</td>
            <td
              v-for="surface in PUBLIC_AI_SURFACES"
              :key="surface"
              class="py-2 pr-4 text-right tabular-nums"
            >
              {{
                t('admin.aiUsage.public.counters', {
                  conversations: formatNumber(day.bySurface[surface].conversations),
                  tokens: formatNumber(day.bySurface[surface].tokensUsed),
                })
              }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="mt-3 text-xs text-fg-subtle">{{ t('admin.aiUsage.public.note') }}</p>
  </BaseCard>
</template>
