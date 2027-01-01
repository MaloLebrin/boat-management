<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { computed } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useAdminCatalogLabels } from '~/composables/use_admin_catalog_labels'
import { useT } from '~/composables/use_t'
import { ADMIN_CATALOG_PARENT_KINDS, isSharedCatalogKind } from '#shared/constants/admin_catalog'
import type { AdminCatalogKind, AdminCatalogRow } from '#shared/types/admin_catalog'

/** Entrées d'un référentiel, avec leur utilisation chez les clients (#1362). */
const props = defineProps<{
  kind: AdminCatalogKind
  entries: AdminCatalogRow[]
}>()

const { t } = useT()
const { tagLabel, usageLines } = useAdminCatalogLabels()

const shared = computed(() => isSharedCatalogKind(props.kind))
/** Une marque n'a pas de parent ; un port a son organisation. */
const hasParent = computed(() => !shared.value || Boolean(ADMIN_CATALOG_PARENT_KINDS[props.kind]))
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-catalogs-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.catalogs.columns.name') }}</th>
          <th v-if="hasParent" scope="col" class="px-4 py-3">
            {{ t(`admin.catalogs.parents.${kind}`) }}
          </th>
          <th scope="col" class="px-4 py-3">{{ t(`admin.catalogs.tags.${kind}`) }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.catalogs.columns.usage') }}</th>
          <th v-if="shared" scope="col" class="px-4 py-3">
            {{ t('admin.catalogs.columns.state') }}
          </th>
          <th v-if="shared" scope="col" class="px-4 py-3">
            <span class="sr-only">{{ t('admin.catalogs.columns.actions') }}</span>
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr v-for="entry in entries" :key="entry.id" :data-testid="`admin-catalog-row-${entry.id}`">
          <td class="px-4 py-3">
            <span class="font-medium text-fg">{{ entry.name }}</span>
            <span v-if="entry.detail" class="block text-xs text-fg-muted">{{ entry.detail }}</span>
            <span v-if="entry.aliases.length > 0" class="block text-xs text-fg-subtle">
              {{ t('admin.catalogs.aliases', { list: entry.aliases.join(', ') }) }}
            </span>
          </td>
          <td v-if="hasParent" class="px-4 py-3 text-fg-muted">
            <Link
              v-if="!shared && entry.parentId !== null"
              route="admin.organizations.show"
              :params="{ id: entry.parentId }"
              class="text-brand hover:underline"
            >
              {{ entry.parentName }}
            </Link>
            <template v-else>{{ entry.parentName }}</template>
          </td>
          <td class="px-4 py-3 text-fg-muted">
            {{ entry.tags.map((tag) => tagLabel(kind, tag)).join(', ') }}
          </td>
          <td class="px-4 py-3 text-fg-muted tabular-nums" data-testid="admin-catalog-usage">
            <span
              v-for="line in usageLines(kind, entry.usage)"
              :key="line"
              class="block whitespace-nowrap"
            >
              {{ line }}
            </span>
            <template v-if="usageLines(kind, entry.usage).length === 0">
              {{ t('admin.catalogs.usage.none') }}
            </template>
          </td>
          <td v-if="shared" class="space-y-1 px-4 py-3">
            <BaseBadge v-if="!entry.active" variant="warning">
              {{ t('admin.catalogs.states.inactive') }}
            </BaseBadge>
            <BaseBadge v-if="entry.edited" variant="info">
              {{ t('admin.catalogs.states.edited') }}
            </BaseBadge>
          </td>
          <td v-if="shared" class="px-4 py-3 text-right">
            <Link
              route="admin.catalogs.edit"
              :params="{ kind, id: entry.id }"
              class="font-medium text-brand hover:underline"
              :aria-label="t('admin.catalogs.editEntry', { name: entry.name })"
            >
              {{ t('admin.catalogs.edit') }}
            </Link>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
