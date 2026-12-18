<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { isAppLocale } from '#shared/helpers/locale_path'
import type { AdminContactMessageDetail } from '#shared/types/admin'

/** Expéditeur, contexte et traitement d'un message, fiche `/admin/contact-messages/:id` (#1125, #1136). */
const props = defineProps<{
  message: AdminContactMessageDetail
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()

const rows = computed(() => {
  const message = props.message
  const none = t('admin.contactMessages.show.none')
  return [
    {
      key: 'sender',
      label: t('admin.contactMessages.show.sender'),
      value: `${message.firstName} ${message.lastName}`,
    },
    { key: 'email', label: t('admin.contactMessages.show.email'), value: message.email },
    {
      key: 'organization',
      label: t('admin.contactMessages.show.organization'),
      value: message.organization ?? none,
    },
    {
      key: 'fleetSize',
      label: t('admin.contactMessages.show.fleetSize'),
      value: message.fleetSize ?? none,
    },
    {
      key: 'locale',
      label: t('admin.contactMessages.show.locale'),
      // Une locale hors de l'app (donnée ancienne) reste affichée telle quelle.
      value: isAppLocale(message.locale)
        ? t(`admin.contactMessages.locales.${message.locale}`)
        : message.locale,
    },
    {
      key: 'receivedAt',
      label: t('admin.contactMessages.show.receivedAt'),
      value: formatDateTime(message.createdAt),
    },
    {
      key: 'status',
      label: t('admin.contactMessages.show.status'),
      value: t(`admin.contactMessages.statuses.${message.status}`),
    },
    // Clôture (#1136) : seulement pour un message traité ou archivé.
    ...(message.handledAt === null
      ? []
      : [
          {
            key: 'handledAt',
            label: t('admin.contactMessages.show.handledAt'),
            value: formatDateTime(message.handledAt),
          },
          {
            key: 'handledBy',
            label: t('admin.contactMessages.show.handledBy'),
            value: message.handledByEmail ?? t('admin.contactMessages.show.deletedAdmin'),
          },
        ]),
  ]
})
</script>

<template>
  <BaseCard>
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.contactMessages.show.details') }}</h2>
    </template>
    <dl class="divide-y divide-border text-sm" data-testid="admin-contact-message-details">
      <div v-for="row in rows" :key="row.key" class="flex justify-between gap-4 py-2">
        <dt class="text-fg-muted">{{ row.label }}</dt>
        <dd class="text-right font-medium break-all text-fg">{{ row.value }}</dd>
      </div>
    </dl>
  </BaseCard>
</template>
