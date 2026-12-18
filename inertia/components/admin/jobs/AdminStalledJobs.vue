<script setup lang="ts">
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminStalledJob } from '#shared/types/admin'

/** Jobs pris en charge et jamais terminés (#1159). */
defineProps<{
  stalled: AdminStalledJob[]
  lateMinutes: number
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()
</script>

<template>
  <section class="space-y-3" :aria-label="t('admin.jobs.stalled.label')">
    <div>
      <BaseHeading level="2">{{ t('admin.jobs.stalled.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted">
        {{ t('admin.jobs.stalled.intro', { minutes: String(lateMinutes) }) }}
      </p>
    </div>
    <p
      v-if="stalled.length === 0"
      class="text-sm text-fg-muted"
      data-testid="admin-jobs-stalled-empty"
    >
      {{ t('admin.jobs.stalled.empty') }}
    </p>
    <ul
      v-else
      class="divide-y divide-border rounded-(--radius-card) border border-border bg-surface-elevated"
      data-testid="admin-jobs-stalled"
    >
      <li v-for="job in stalled" :key="`${job.queue}:${job.id}`" class="px-4 py-3 text-sm">
        <p class="font-mono font-medium text-fg">
          {{ job.jobName }} <span class="text-fg-muted">· {{ job.queue }}</span>
        </p>
        <p class="text-xs text-fg-muted">
          {{ t('admin.jobs.stalled.acquiredAt', { date: formatDateTime(job.acquiredAt) }) }}
        </p>
      </li>
    </ul>
  </section>
</template>
