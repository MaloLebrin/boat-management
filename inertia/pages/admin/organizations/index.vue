<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminOrganizationsTable from '~/components/admin/organizations/AdminOrganizationsTable.vue'
import AdminOrganizationsToolbar from '~/components/admin/organizations/AdminOrganizationsToolbar.vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_ORGANIZATIONS_PATH } from '#shared/constants/admin'
import type { AdminOrganizationsIndexProps } from '#shared/types/admin'

/** Organisations clientes, en lecture seule (#1123). Démo publique exclue. */
const props = defineProps<AdminOrganizationsIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

function onPageChange(page: number) {
  visitList(ADMIN_ORGANIZATIONS_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.organizations.title')" />
  <AdminShell>
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <BaseHeading level="1">{{ t('admin.organizations.title') }}</BaseHeading>
        <p class="mt-1 text-sm text-fg-muted" data-testid="admin-organizations-count">
          {{
            t('admin.organizations.count', {
              count: String(organizations.meta.total),
              formatted: formatNumber(organizations.meta.total),
            })
          }}
        </p>
      </div>
      <BaseButton
        route="admin.organizations.create"
        variant="primary"
        size="sm"
        data-testid="admin-organizations-create"
      >
        {{ t('admin.organizations.create.cta') }}
      </BaseButton>
    </header>

    <AdminOrganizationsToolbar :filters="filters" />

    <BaseEmptyState
      v-if="organizations.data.length === 0"
      :title="t('admin.organizations.empty')"
    />
    <template v-else>
      <AdminOrganizationsTable :organizations="organizations.data" />
      <BasePagination
        v-if="organizations.meta.lastPage > 1"
        :page="organizations.meta.currentPage"
        :page-count="organizations.meta.lastPage"
        @update:page="onPageChange"
      />
    </template>
  </AdminShell>
</template>
