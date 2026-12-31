<script setup lang="ts">
import { computed } from 'vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import { useAdminCatalogLabels } from '~/composables/use_admin_catalog_labels'
import { useT } from '~/composables/use_t'
import type { AdminCatalogEntry, AdminSharedCatalogKind } from '#shared/types/admin_catalog'

/** Portée d'une écriture, dite avant l'enregistrement (#1362). */
const props = defineProps<{
  kind: AdminSharedCatalogKind
  /** `null` : création. */
  entry: AdminCatalogEntry | null
}>()

const { t } = useT()
const { usageLines } = useAdminCatalogLabels()

const lines = computed(() => (props.entry ? usageLines(props.kind, props.entry.usage) : []))
</script>

<template>
  <BaseAlert variant="warning" class="max-w-2xl" data-testid="admin-catalog-usage-notice">
    <p>{{ t(entry ? 'admin.catalogs.notice.edit' : 'admin.catalogs.notice.create') }}</p>
    <template v-if="entry">
      <p class="mt-2 font-medium">
        {{
          lines.length > 0
            ? t('admin.catalogs.notice.usage', { list: lines.join(' · ') })
            : t('admin.catalogs.notice.unused')
        }}
      </p>
      <p class="mt-2">{{ t('admin.catalogs.notice.text') }}</p>
    </template>
    <p class="mt-2">{{ t('admin.catalogs.notice.frozen') }}</p>
  </BaseAlert>
</template>
