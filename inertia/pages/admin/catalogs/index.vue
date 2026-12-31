<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminCatalogTable from '~/components/admin/catalogs/AdminCatalogTable.vue'
import AdminCatalogToolbar from '~/components/admin/catalogs/AdminCatalogToolbar.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import BaseTabs from '~/components/base/BaseTabs.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_CATALOGS_PATH, isSharedCatalogKind } from '#shared/constants/admin_catalog'
import { ADMIN_CATALOG_KINDS, type AdminCatalogsIndexProps } from '#shared/types/admin_catalog'

/** Référentiels partagés par tous les clients, un onglet chacun (#1362). */
const props = defineProps<AdminCatalogsIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

const tabs = computed(() =>
  ADMIN_CATALOG_KINDS.map((key) => ({ key, label: t(`admin.catalogs.kinds.${key}`) }))
)
const shared = computed(() => isSharedCatalogKind(props.kind))

/** Le parent filtré est repris : on complète souvent la marque qu'on consulte. */
const createHref = computed(() => {
  const query = props.filters.parent === null ? '' : `?parent=${props.filters.parent}`
  return `${ADMIN_CATALOGS_PATH}/${props.kind}/create${query}`
})

function onPageChange(page: number) {
  visitList(`${ADMIN_CATALOGS_PATH}/${props.kind}`, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.catalogs.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.catalogs.title') }}</BaseHeading>
      <p class="mt-1 max-w-3xl text-sm text-fg-muted">
        {{ t(shared ? 'admin.catalogs.intro' : 'admin.catalogs.portsIntro') }}
      </p>
    </header>

    <BaseTabs
      :tabs="tabs"
      :model-value="kind"
      data-testid="admin-catalogs-tabs"
      @update:model-value="router.get(`${ADMIN_CATALOGS_PATH}/${$event}`)"
    />

    <AdminCatalogToolbar :key="kind" :kind="kind" :filters="filters" :parents="parents" />

    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-fg-muted" data-testid="admin-catalogs-count">
        {{
          t('admin.catalogs.count', {
            count: String(entries.meta.total),
            formatted: formatNumber(entries.meta.total),
          })
        }}
      </p>
      <BaseButton
        v-if="shared"
        variant="primary"
        size="sm"
        :href="createHref"
        data-testid="admin-catalogs-create"
      >
        {{ t('admin.catalogs.add') }}
      </BaseButton>
    </div>

    <BaseEmptyState v-if="entries.data.length === 0" :title="t('admin.catalogs.empty')" />
    <template v-else>
      <AdminCatalogTable :kind="kind" :entries="entries.data" />
      <BasePagination
        v-if="entries.meta.lastPage > 1"
        :page="entries.meta.currentPage"
        :page-count="entries.meta.lastPage"
        @update:page="onPageChange"
      />
      <p v-if="shared" class="text-xs text-fg-subtle">{{ t('admin.catalogs.usage.hint') }}</p>
    </template>
  </AdminShell>
</template>
