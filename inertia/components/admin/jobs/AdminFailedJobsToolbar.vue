<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { visitList } from '~/composables/use_list_filters'
import { useT } from '~/composables/use_t'
import { ADMIN_JOBS_PATH } from '#shared/constants/admin'
import type { AdminFailedJobFacets, AdminFailedJobFilters } from '#shared/types/admin'

/** Filtres de la liste des jobs en échec (#1159) : file et nom de job. */
const props = defineProps<{
  filters: AdminFailedJobFilters
  facets: AdminFailedJobFacets
}>()

const { t } = useT()

const queueOptions = computed(() =>
  props.facets.queues.map((queue) => ({ label: queue, value: queue }))
)
const jobOptions = computed(() =>
  props.facets.jobNames.map((name) => ({ label: name, value: name }))
)

function apply(next: Partial<AdminFailedJobFilters>) {
  visitList(ADMIN_JOBS_PATH, { ...props.filters, ...next, page: 1 })
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-12 md:items-end" data-testid="admin-failed-jobs-toolbar">
    <div class="md:col-span-4">
      <BaseSelect
        :label="t('admin.jobs.failed.filters.queue')"
        :model-value="filters.queue"
        :options="queueOptions"
        allow-empty
        :placeholder="t('admin.jobs.failed.filters.all')"
        @update:model-value="(value) => apply({ queue: String(value) })"
      />
    </div>
    <div class="md:col-span-4">
      <BaseSelect
        :label="t('admin.jobs.failed.filters.job')"
        :model-value="filters.job"
        :options="jobOptions"
        allow-empty
        :placeholder="t('admin.jobs.failed.filters.all')"
        @update:model-value="(value) => apply({ job: String(value) })"
      />
    </div>
  </div>
</template>
