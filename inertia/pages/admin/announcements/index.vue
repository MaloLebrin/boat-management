<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminAnnouncementsTable from '~/components/admin/announcements/AdminAnnouncementsTable.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_ANNOUNCEMENTS_PATH } from '#shared/constants/admin'
import type { AdminAnnouncementsIndexProps } from '#shared/types/admin'
import { ANNOUNCEMENT_STATUSES } from '#shared/types/announcement'

/** Annonces plateforme, début le plus récent d'abord (#1364). */
const props = defineProps<AdminAnnouncementsIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

const statusOptions = computed(() =>
  ANNOUNCEMENT_STATUSES.map((value) => ({
    value,
    label: t(`admin.announcements.statuses.${value}`),
  }))
)

function onStatusChange(status: string | number) {
  visitList(ADMIN_ANNOUNCEMENTS_PATH, { status, page: 1 })
}

function onPageChange(page: number) {
  visitList(ADMIN_ANNOUNCEMENTS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.announcements.title')" />
  <AdminShell>
    <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <BaseHeading level="1">{{ t('admin.announcements.title') }}</BaseHeading>
        <p class="mt-1 max-w-2xl text-sm text-fg-muted">{{ t('admin.announcements.intro') }}</p>
        <p class="mt-1 text-sm text-fg-muted" data-testid="admin-announcements-count">
          {{
            t('admin.announcements.count', {
              count: String(announcements.meta.total),
              formatted: formatNumber(announcements.meta.total),
            })
          }}
        </p>
      </div>
      <BaseButton :href="`${ADMIN_ANNOUNCEMENTS_PATH}/create`" class="shrink-0">
        {{ t('admin.announcements.new') }}
      </BaseButton>
    </header>

    <div class="max-w-xs">
      <BaseSelect
        :label="t('admin.announcements.filters.status')"
        :model-value="filters.status"
        :options="statusOptions"
        allow-empty
        :placeholder="t('admin.announcements.filters.allStatuses')"
        @update:model-value="onStatusChange"
      />
    </div>

    <BaseEmptyState
      v-if="announcements.data.length === 0"
      :title="t('admin.announcements.empty')"
    />
    <template v-else>
      <AdminAnnouncementsTable :announcements="announcements.data" />
      <BasePagination
        v-if="announcements.meta.lastPage > 1"
        :page="announcements.meta.currentPage"
        :page-count="announcements.meta.lastPage"
        @update:page="onPageChange"
      />
    </template>
  </AdminShell>
</template>
