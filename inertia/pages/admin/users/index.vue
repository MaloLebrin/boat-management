<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminUsersTable from '~/components/admin/users/AdminUsersTable.vue'
import AdminUsersToolbar from '~/components/admin/users/AdminUsersToolbar.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_USERS_PATH } from '#shared/constants/admin'
import type { AdminUsersIndexProps } from '#shared/types/admin'

/** Comptes utilisateurs, en lecture seule (#1124). Compte démo exclu. */
const props = defineProps<AdminUsersIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

function onPageChange(page: number) {
  visitList(ADMIN_USERS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.users.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.users.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted" data-testid="admin-users-count">
        {{
          t('admin.users.count', {
            count: String(users.meta.total),
            formatted: formatNumber(users.meta.total),
          })
        }}
      </p>
    </header>

    <AdminUsersToolbar :filters="filters" />

    <BaseEmptyState v-if="users.data.length === 0" :title="t('admin.users.empty')" />
    <template v-else>
      <AdminUsersTable :users="users.data" />
      <BasePagination
        v-if="users.meta.lastPage > 1"
        :page="users.meta.currentPage"
        :page-count="users.meta.lastPage"
        @update:page="onPageChange"
      />
    </template>
  </AdminShell>
</template>
