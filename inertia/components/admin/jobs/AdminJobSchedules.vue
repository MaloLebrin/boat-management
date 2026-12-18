<script setup lang="ts">
import { computed } from 'vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { AdminJobSchedule } from '#shared/types/admin'

/**
 * Tâches planifiées de `start/scheduler.ts` (#1159) : dernier et prochain
 * passage. Une tâche en retard veut dire qu'aucun worker ne tourne.
 */
const props = defineProps<{
  schedules: AdminJobSchedule[]
  lateMinutes: number
  recentFailureHours: number
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()
const { formatNumber } = useNumberFormat()

const lateCount = computed(() => props.schedules.filter((schedule) => schedule.late).length)

function planning(schedule: AdminJobSchedule): string {
  if (schedule.cronExpression) return `${schedule.cronExpression} (${schedule.timezone})`
  if (schedule.everyMs !== null) {
    return t('admin.jobs.schedules.every', {
      seconds: formatNumber(Math.round(schedule.everyMs / 1000)),
    })
  }
  return '—'
}

function dateOrNever(value: string | null): string {
  return value ? formatDateTime(value) : t('admin.jobs.schedules.never')
}
</script>

<template>
  <section class="space-y-3" :aria-label="t('admin.jobs.schedules.label')">
    <BaseHeading level="2">{{ t('admin.jobs.schedules.title') }}</BaseHeading>

    <BaseAlert v-if="lateCount > 0" variant="warning" data-testid="admin-jobs-late-alert">
      {{
        t('admin.jobs.schedules.lateAlert', {
          count: String(lateCount),
          minutes: String(lateMinutes),
        })
      }}
    </BaseAlert>

    <p v-if="schedules.length === 0" class="text-sm text-fg-muted">
      {{ t('admin.jobs.schedules.empty') }}
    </p>
    <div
      v-else
      class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated"
    >
      <table class="w-full text-left text-sm" data-testid="admin-jobs-schedules">
        <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
          <tr>
            <th scope="col" class="px-4 py-3">{{ t('admin.jobs.schedules.columns.task') }}</th>
            <th scope="col" class="px-4 py-3">{{ t('admin.jobs.schedules.columns.cron') }}</th>
            <th scope="col" class="px-4 py-3">{{ t('admin.jobs.schedules.columns.lastRun') }}</th>
            <th scope="col" class="px-4 py-3">{{ t('admin.jobs.schedules.columns.nextRun') }}</th>
            <th scope="col" class="px-4 py-3">{{ t('admin.jobs.schedules.columns.status') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="schedule in schedules" :key="schedule.id" :data-schedule="schedule.id">
            <td class="px-4 py-3">
              <p class="font-medium text-fg">{{ schedule.id }}</p>
              <p class="font-mono text-xs text-fg-muted">{{ schedule.jobName }}</p>
            </td>
            <td class="px-4 py-3 font-mono text-xs whitespace-nowrap text-fg-muted">
              {{ planning(schedule) }}
            </td>
            <td class="px-4 py-3 whitespace-nowrap">
              <p class="text-fg">{{ dateOrNever(schedule.lastRunAt) }}</p>
              <p class="text-xs text-fg-muted">
                {{
                  t('admin.jobs.schedules.runCount', {
                    count: String(schedule.runCount),
                  })
                }}
              </p>
            </td>
            <td class="px-4 py-3 whitespace-nowrap text-fg">
              {{ dateOrNever(schedule.nextRunAt) }}
            </td>
            <td class="px-4 py-3">
              <BaseBadge v-if="schedule.paused" variant="neutral">
                {{ t('admin.jobs.schedules.badges.paused') }}
              </BaseBadge>
              <BaseBadge v-else-if="schedule.late" variant="warning" data-testid="admin-job-late">
                {{ t('admin.jobs.schedules.badges.late') }}
              </BaseBadge>
              <BaseBadge v-else variant="success">
                {{ t('admin.jobs.schedules.badges.ok') }}
              </BaseBadge>
              <p
                v-if="schedule.recentFailures > 0"
                class="mt-1 text-xs text-danger"
                data-testid="admin-job-recent-failures"
              >
                {{
                  t('admin.jobs.schedules.recentFailures', {
                    count: String(schedule.recentFailures),
                    hours: String(recentFailureHours),
                  })
                }}
              </p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
