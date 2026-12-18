<script setup lang="ts">
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminJobQueue } from '#shared/types/admin'

/** Files de la queue (#1159) : jobs par statut, et une file que plus rien ne consomme. */
defineProps<{
  queues: AdminJobQueue[]
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()
const { formatNumber } = useNumberFormat()

const COUNTS = ['pending', 'delayed', 'active', 'failed'] as const
</script>

<template>
  <section class="space-y-3" :aria-label="t('admin.jobs.queues.label')">
    <BaseHeading level="2">{{ t('admin.jobs.queues.title') }}</BaseHeading>
    <p v-if="queues.length === 0" class="text-sm text-fg-muted">
      {{ t('admin.jobs.queues.empty') }}
    </p>
    <div
      v-else
      class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated"
    >
      <table class="w-full text-left text-sm" data-testid="admin-jobs-queues">
        <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
          <tr>
            <th scope="col" class="px-4 py-3">{{ t('admin.jobs.queues.columns.queue') }}</th>
            <th v-for="count in COUNTS" :key="count" scope="col" class="px-4 py-3 text-right">
              {{ t(`admin.jobs.queues.columns.${count}`) }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="queue in queues" :key="queue.name" :data-queue="queue.name">
            <td class="px-4 py-3">
              <p class="flex items-center gap-2 font-mono font-medium text-fg">
                {{ queue.name }}
                <BaseBadge
                  v-if="queue.backlogged"
                  variant="warning"
                  data-testid="admin-queue-backlogged"
                >
                  {{ t('admin.jobs.queues.badges.backlogged') }}
                </BaseBadge>
              </p>
              <p v-if="queue.oldestPendingAt" class="text-xs text-fg-muted">
                {{
                  t('admin.jobs.queues.oldestPending', {
                    date: formatDateTime(queue.oldestPendingAt),
                  })
                }}
              </p>
            </td>
            <td
              v-for="count in COUNTS"
              :key="count"
              :class="[
                'px-4 py-3 text-right tabular-nums',
                count === 'failed' && queue.failed > 0 ? 'font-semibold text-danger' : 'text-fg',
              ]"
            >
              {{ formatNumber(queue[count]) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
