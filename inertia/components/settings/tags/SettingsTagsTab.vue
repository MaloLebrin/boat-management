<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { ref } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import SettingsTagForm from '~/components/settings/tags/SettingsTagForm.vue'
import SettingsTagRow from '~/components/settings/tags/SettingsTagRow.vue'
import { usePermissions } from '~/composables/use_permissions'
import { useT } from '~/composables/use_t'
import { SETTINGS_TAGS_PATH } from '#shared/constants/tags'
import type { SettingsTagsProps, TagRow } from '#shared/types/tag'

/** Catalogue de tags de l'organisation (#1157). */
const props = defineProps<SettingsTagsProps>()

const { t } = useT()
const { can } = usePermissions()

const deleting = ref<TagRow | null>(null)

function confirmDelete() {
  if (!deleting.value) return
  router.delete(`${SETTINGS_TAGS_PATH}/${deleting.value.id}`, {
    preserveScroll: true,
    onFinish: () => (deleting.value = null),
  })
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <BaseHeading level="2" class="mb-2">{{ t('settings.tags.title') }}</BaseHeading>
      <p class="text-sm text-fg-muted">{{ t('settings.tags.description') }}</p>
      <p class="mt-1 text-xs text-fg-subtle" data-testid="tags-count">
        {{ t('settings.tags.count', { count: String(tags.length), limit: String(limit) }) }}
      </p>
    </div>

    <SettingsTagForm v-if="can('tags.manage')" :disabled="props.tags.length >= props.limit" />

    <BaseEmptyState
      v-if="tags.length === 0"
      :title="t('settings.tags.empty.title')"
      :description="t('settings.tags.empty.description')"
    />

    <BaseCard v-else class="overflow-x-auto p-0" data-testid="tag-list">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-border">
            <th class="px-4 py-3 text-left font-medium text-fg-muted">
              {{ t('settings.tags.columns.tag') }}
            </th>
            <th class="px-4 py-3 text-left font-medium text-fg-muted">
              {{ t('settings.tags.columns.usage') }}
            </th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          <SettingsTagRow
            v-for="tag in tags"
            :key="tag.id"
            :tag="tag"
            :can-manage="can('tags.manage')"
            :can-delete="can('tags.delete')"
            @delete="(row: TagRow) => (deleting = row)"
          />
        </tbody>
      </table>
    </BaseCard>

    <BaseConfirmModal
      :open="deleting !== null"
      :title="t('settings.tags.deleteTitle', { name: deleting?.name ?? '' })"
      :message="t('settings.tags.deleteMessage', { count: String(deleting?.usageCount ?? 0) })"
      :confirm-label="t('settings.tags.delete')"
      @update:open="(value: boolean) => !value && (deleting = null)"
      @confirm="confirmDelete"
    />
  </div>
</template>
