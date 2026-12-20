<script setup lang="ts">
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminFailedJob } from '#shared/types/admin'

/** Tableau des jobs en échec (#1159). Le payload n'y figure jamais. */
defineProps<{
  jobs: AdminFailedJob[]
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()
const { formatNumber } = useNumberFormat()
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-failed-jobs-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.jobs.failed.columns.job') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.jobs.failed.columns.queue') }}</th>
          <th scope="col" class="px-4 py-3 text-right">
            {{ t('admin.jobs.failed.columns.attempts') }}
          </th>
          <th scope="col" class="px-4 py-3">{{ t('admin.jobs.failed.columns.failedAt') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.jobs.failed.columns.error') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr v-for="job in jobs" :key="`${job.queue}:${job.id}`">
          <td class="px-4 py-3 font-mono font-medium text-fg">{{ job.jobName }}</td>
          <td class="px-4 py-3 font-mono text-fg-muted">{{ job.queue }}</td>
          <td class="px-4 py-3 text-right tabular-nums">{{ formatNumber(job.attempts) }}</td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ job.failedAt ? formatDateTime(job.failedAt) : '—' }}
          </td>
          <td class="px-4 py-3 text-danger">
            <span v-if="job.error" class="font-mono text-xs break-words">{{ job.error }}</span>
            <span v-else class="text-fg-muted">{{ t('admin.jobs.failed.noError') }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
