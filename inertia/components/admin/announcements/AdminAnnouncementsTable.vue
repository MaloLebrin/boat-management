<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { ref } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { announcementStatusVariant } from '~/utils/status_variants'
import { ADMIN_ANNOUNCEMENTS_PATH } from '#shared/constants/admin'
import type { AdminAnnouncementRow } from '#shared/types/admin'

/** Tableau de `/admin/announcements` (#1364), avec modification et suppression. */
defineProps<{ announcements: AdminAnnouncementRow[] }>()

const { t } = useT()
const { formatDateTime } = useDateFormat()

const toDelete = ref<AdminAnnouncementRow | null>(null)

function onConfirmDelete() {
  if (!toDelete.value) return
  router.delete(`${ADMIN_ANNOUNCEMENTS_PATH}/${toDelete.value.id}`, { preserveScroll: true })
}
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-announcements-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.announcements.columns.message') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.announcements.columns.status') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.announcements.columns.kind') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.announcements.columns.audience') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.announcements.columns.period') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.announcements.columns.actions') }}</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr
          v-for="announcement in announcements"
          :key="announcement.id"
          :data-testid="`admin-announcement-row-${announcement.id}`"
        >
          <td class="min-w-64 px-4 py-3">
            <p lang="fr" class="break-words text-fg">{{ announcement.messageFr }}</p>
            <p lang="en" class="mt-1 break-words text-fg-muted">{{ announcement.messageEn }}</p>
          </td>
          <td class="px-4 py-3">
            <BaseBadge :variant="announcementStatusVariant(announcement.status)">
              {{ t(`admin.announcements.statuses.${announcement.status}`) }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3">{{ t(`admin.announcements.kinds.${announcement.kind}`) }}</td>
          <td class="px-4 py-3">
            {{ t(`admin.announcements.audiences.${announcement.audience}`) }}
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            <p>
              {{
                t('admin.announcements.periodStart', {
                  date: formatDateTime(announcement.startsAt),
                })
              }}
            </p>
            <p>
              {{
                t('admin.announcements.periodEnd', { date: formatDateTime(announcement.endsAt) })
              }}
            </p>
          </td>
          <td class="px-4 py-3">
            <div class="flex gap-2">
              <BaseButton
                size="sm"
                variant="secondary"
                :href="`${ADMIN_ANNOUNCEMENTS_PATH}/${announcement.id}/edit`"
                :aria-label="t('admin.announcements.editLabel', { id: String(announcement.id) })"
              >
                {{ t('admin.announcements.edit') }}
              </BaseButton>
              <BaseButton
                size="sm"
                variant="ghost"
                :aria-label="t('admin.announcements.deleteLabel', { id: String(announcement.id) })"
                :data-testid="`admin-announcement-delete-${announcement.id}`"
                @click="toDelete = announcement"
              >
                {{ t('admin.announcements.delete') }}
              </BaseButton>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <BaseConfirmModal
      :open="toDelete !== null"
      :title="t('admin.announcements.deleteTitle')"
      :message="t('admin.announcements.deleteMessage')"
      :confirm-label="t('admin.announcements.delete')"
      @update:open="toDelete = null"
      @confirm="onConfirmDelete"
    />
  </div>
</template>
