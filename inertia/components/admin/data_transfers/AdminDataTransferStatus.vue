<script setup lang="ts">
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { dataTransferStateVariant } from '~/utils/status_variants'
import type { AdminDataTransferRow } from '#shared/types/admin'

/** État d'un import ou d'un export, sa raison et ses échéances (#1365). */
defineProps<{
  transfer: AdminDataTransferRow
}>()

const { t } = useT()
const { formatDateTime, formatDate } = useDateFormat()
</script>

<template>
  <BaseBadge class="whitespace-nowrap" :variant="dataTransferStateVariant(transfer.state)">
    {{ t(`admin.dataTransfers.states.${transfer.state}`) }}
  </BaseBadge>
  <p v-if="transfer.failureReason" class="mt-1 text-xs text-fg-muted">
    {{ t(`admin.dataTransfers.failureReasons.${transfer.failureReason}`) }}
  </p>
  <p v-if="transfer.queuedAt" class="mt-1 text-xs whitespace-nowrap text-fg-muted">
    {{ t('admin.dataTransfers.queuedAt', { date: formatDateTime(transfer.queuedAt) }) }}
  </p>
  <p v-if="transfer.failedAt" class="mt-1 text-xs whitespace-nowrap text-fg-muted">
    {{ t('admin.dataTransfers.failedAt', { date: formatDateTime(transfer.failedAt) }) }}
  </p>
  <p v-if="transfer.keptUntil" class="mt-1 text-xs whitespace-nowrap text-fg-subtle">
    {{ t('admin.dataTransfers.keptUntil', { date: formatDate(transfer.keptUntil) }) }}
  </p>
</template>
