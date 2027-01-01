<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import AdminDataTransferStatus from '~/components/admin/data_transfers/AdminDataTransferStatus.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_DATA_TRANSFERS_PATH } from '#shared/constants/admin'
import { EXPORT_RETENTION_DAYS } from '#shared/constants/exports'
import type { AdminDataTransferKind, AdminDataTransferRow } from '#shared/types/admin'

/**
 * Tableau de `/admin/data-transfers` (#1365). La relance passe par une
 * confirmation ; le serveur relit l'état sous verrou et peut encore la refuser.
 */
const props = defineProps<{
  kind: AdminDataTransferKind
  transfers: AdminDataTransferRow[]
}>()

const { t } = useT()
const { formatDateTime } = useDateFormat()
const { formatNumber } = useNumberFormat()

const COLUMNS = [
  'type',
  'organization',
  'requester',
  'rows',
  'createdAt',
  'state',
  'action',
] as const

const retrying = ref<number | null>(null)
const submitting = ref(false)
const confirmOpen = computed({
  get: () => retrying.value !== null,
  set: (open: boolean) => {
    if (!open) retrying.value = null
  },
})

function typeLabel(transfer: AdminDataTransferRow): string {
  return props.kind === 'import'
    ? t(`settings.import.types.${transfer.type}`)
    : t(`settings.exports.types.${transfer.type}`)
}

function onConfirm() {
  if (retrying.value === null) return
  const segment = props.kind === 'import' ? 'imports' : 'exports'
  router.post(
    `${ADMIN_DATA_TRANSFERS_PATH}/${segment}/${retrying.value}/retry`,
    {},
    {
      preserveScroll: true,
      onStart: () => {
        submitting.value = true
      },
      onFinish: () => {
        submitting.value = false
      },
    }
  )
}
</script>

<template>
  <div class="overflow-x-auto rounded-(--radius-card) border border-border bg-surface-elevated">
    <table class="w-full text-left text-sm" data-testid="admin-data-transfers-table">
      <thead class="border-b border-border bg-surface-muted text-xs text-fg-muted uppercase">
        <tr>
          <th v-for="column in COLUMNS" :key="column" scope="col" class="px-4 py-3">
            {{ t(`admin.dataTransfers.columns.${column}`) }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr
          v-for="transfer in transfers"
          :key="transfer.id"
          :data-testid="`admin-data-transfer-row-${transfer.id}`"
        >
          <td class="px-4 py-3 font-medium text-fg">
            {{ typeLabel(transfer) }}
            <span class="block text-xs font-normal text-fg-subtle">#{{ transfer.id }}</span>
          </td>
          <td class="px-4 py-3">
            <Link
              v-if="transfer.organization"
              route="admin.organizations.show"
              :params="{ id: transfer.organization.id }"
              class="text-brand hover:underline"
            >
              {{ transfer.organization.name }}
            </Link>
            <span v-else class="text-fg-muted">{{ t('admin.dataTransfers.none') }}</span>
          </td>
          <td class="px-4 py-3">
            <Link
              v-if="transfer.requester"
              route="admin.users.show"
              :params="{ id: transfer.requester.id }"
              class="break-all text-brand hover:underline"
            >
              {{ transfer.requester.email }}
            </Link>
            <span v-else class="text-fg-muted">{{ t('admin.dataTransfers.deletedUser') }}</span>
          </td>
          <td class="px-4 py-3 text-fg-muted tabular-nums">
            {{
              transfer.rowCount === null
                ? t('admin.dataTransfers.none')
                : formatNumber(transfer.rowCount)
            }}
          </td>
          <td class="px-4 py-3 whitespace-nowrap text-fg-muted">
            {{ formatDateTime(transfer.createdAt) }}
          </td>
          <td class="px-4 py-3" data-testid="admin-data-transfer-state">
            <AdminDataTransferStatus :transfer="transfer" />
          </td>
          <td class="px-4 py-3" data-testid="admin-data-transfer-action">
            <BaseButton
              v-if="transfer.retry === 'available'"
              variant="secondary"
              size="sm"
              type="button"
              :disabled="submitting"
              :aria-label="t('admin.dataTransfers.retry.label', { id: String(transfer.id) })"
              :data-testid="`admin-data-transfer-retry-${transfer.id}`"
              @click="retrying = transfer.id"
            >
              {{ t('admin.dataTransfers.retry.button') }}
            </BaseButton>
            <Link
              v-else-if="transfer.retry === 'jobInQueue'"
              route="admin.jobs.index"
              class="text-xs text-brand hover:underline"
            >
              {{ t('admin.dataTransfers.retry.jobInQueue') }}
            </Link>
            <span v-else-if="transfer.retry" class="text-xs text-fg-muted">
              {{ t(`admin.dataTransfers.retry.${transfer.retry}`) }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="t(`admin.dataTransfers.retry.${kind}.title`)"
      :message="
        t(`admin.dataTransfers.retry.${kind}.message`, { days: String(EXPORT_RETENTION_DAYS) })
      "
      :confirm-label="t('admin.dataTransfers.retry.button')"
      @confirm="onConfirm"
    />
  </div>
</template>
