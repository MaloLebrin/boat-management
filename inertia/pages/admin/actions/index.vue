<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminActionsTable from '~/components/admin/actions/AdminActionsTable.vue'
import AdminActionsToolbar from '~/components/admin/actions/AdminActionsToolbar.vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_ACTIONS_PATH } from '#shared/constants/admin'
import type { AdminActionsIndexProps } from '#shared/types/admin'

/** Journal des actions des admins plateforme, les plus récentes d'abord (#1127). */
const props = defineProps<AdminActionsIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

function onPageChange(page: number) {
  visitList(ADMIN_ACTIONS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.actions.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.actions.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted" data-testid="admin-actions-count">
        {{
          t('admin.actions.count', {
            count: String(actions.meta.total),
            formatted: formatNumber(actions.meta.total),
          })
        }}
      </p>
    </header>

    <AdminActionsToolbar :filters="filters" :admins="admins" :organizations="organizations" />

    <BaseEmptyState v-if="actions.data.length === 0" :title="t('admin.actions.empty')" />
    <template v-else>
      <AdminActionsTable :actions="actions.data" />
      <BasePagination
        v-if="actions.meta.lastPage > 1"
        :page="actions.meta.currentPage"
        :page-count="actions.meta.lastPage"
        @update:page="onPageChange"
      />
    </template>
  </AdminShell>
</template>
