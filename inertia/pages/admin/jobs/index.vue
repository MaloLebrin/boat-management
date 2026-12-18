<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminFailedJobsTable from '~/components/admin/jobs/AdminFailedJobsTable.vue'
import AdminFailedJobsToolbar from '~/components/admin/jobs/AdminFailedJobsToolbar.vue'
import AdminJobQueues from '~/components/admin/jobs/AdminJobQueues.vue'
import AdminJobSchedules from '~/components/admin/jobs/AdminJobSchedules.vue'
import AdminStalledJobs from '~/components/admin/jobs/AdminStalledJobs.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_JOBS_PATH } from '#shared/constants/admin'
import type { AdminJobsIndexProps } from '#shared/types/admin'

/**
 * Santé des jobs, en lecture seule (#1159) : tâches planifiées, files, jobs
 * bloqués, puis la liste filtrable des échecs.
 */
const props = defineProps<AdminJobsIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

function onPageChange(page: number) {
  visitList(ADMIN_JOBS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.jobs.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.jobs.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted">{{ t('admin.jobs.intro') }}</p>
    </header>

    <AdminJobSchedules
      :schedules="schedules"
      :late-minutes="lateMinutes"
      :recent-failure-hours="recentFailureHours"
    />

    <AdminJobQueues :queues="queues" />

    <AdminStalledJobs :stalled="stalled" :late-minutes="lateMinutes" />

    <section class="space-y-4" :aria-label="t('admin.jobs.failed.label')">
      <div>
        <BaseHeading level="2">{{ t('admin.jobs.failed.title') }}</BaseHeading>
        <p class="mt-1 text-sm text-fg-muted">
          {{ t('admin.jobs.failed.intro', { days: String(failedRetentionDays) }) }}
        </p>
        <p class="mt-1 text-sm text-fg-muted" data-testid="admin-failed-jobs-count">
          {{
            t('admin.jobs.failed.count', {
              count: String(failed.meta.total),
              formatted: formatNumber(failed.meta.total),
            })
          }}
        </p>
      </div>

      <AdminFailedJobsToolbar :filters="filters" :facets="facets" />

      <BaseEmptyState v-if="failed.data.length === 0" :title="t('admin.jobs.failed.empty')" />
      <template v-else>
        <AdminFailedJobsTable :jobs="failed.data" />
        <BasePagination
          v-if="failed.meta.lastPage > 1"
          :page="failed.meta.currentPage"
          :page-count="failed.meta.lastPage"
          @update:page="onPageChange"
        />
      </template>
    </section>
  </AdminShell>
</template>
