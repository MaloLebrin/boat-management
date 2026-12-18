<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { contactMessageStatusVariant } from '~/utils/status_variants'
import type { AdminContactMessageRow } from '#shared/types/admin'

/** Tableau de la liste `/admin/contact-messages` (#1125). */
defineProps<{
  messages: AdminContactMessageRow[]
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-contact-messages-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th scope="col" class="px-4 py-3">{{ t('admin.contactMessages.columns.sender') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.contactMessages.columns.status') }}</th>
          <th scope="col" class="px-4 py-3">{{ t('admin.contactMessages.columns.subject') }}</th>
          <th scope="col" class="px-4 py-3">
            {{ t('admin.contactMessages.columns.organization') }}
          </th>
          <th scope="col" class="px-4 py-3">{{ t('admin.contactMessages.columns.message') }}</th>
          <th scope="col" class="px-4 py-3">
            {{ t('admin.contactMessages.columns.receivedAt') }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr
          v-for="message in messages"
          :key="message.id"
          :data-testid="`admin-contact-message-row-${message.id}`"
        >
          <td class="px-4 py-3">
            <Link
              route="admin.contactMessages.show"
              :params="{ id: message.id }"
              class="font-medium text-brand hover:underline"
            >
              {{ message.firstName }} {{ message.lastName }}
            </Link>
            <p class="mt-0.5 break-all text-fg-muted">{{ message.email }}</p>
          </td>
          <td class="px-4 py-3" data-testid="admin-contact-message-row-status">
            <BaseBadge :variant="contactMessageStatusVariant(message.status)">
              {{ t(`admin.contactMessages.statuses.${message.status}`) }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3">
            <BaseBadge variant="info">
              {{ t(`admin.contactMessages.subjects.${message.subject}`) }}
            </BaseBadge>
          </td>
          <td class="px-4 py-3 text-fg-muted">
            {{ message.organization ?? t('admin.contactMessages.noOrganization') }}
          </td>
          <td class="max-w-md px-4 py-3 text-fg-muted">
            <p class="line-clamp-2">{{ message.excerpt }}</p>
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDateTime(message.createdAt) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
