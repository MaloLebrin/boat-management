<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import InvoiceListToolbar from '~/components/invoices/InvoiceListToolbar.vue'
import InvoiceStatusBadge from '~/components/invoices/InvoiceStatusBadge.vue'
import InvoicesExportDialog from '~/components/invoices/InvoicesExportDialog.vue'
import { useCanExport } from '~/composables/use_can_export'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { useNumberFormat } from '~/composables/use_number_format'
// Une facture émise est figée (#717) : pas de raccourci « Modifier » dans la liste.
import { canEditInvoice } from '#shared/helpers/invoice_lifecycle'
import type {
  InvoiceListFilters,
  InvoiceRow,
  InvoicesPaginated,
} from '../../../shared/types/invoice'
import type { ClientOption } from '../../../shared/types/client'
import { useRowDeleteConfirmation } from '~/composables/use_row_delete_confirmation'

const props = defineProps<{
  invoices: InvoicesPaginated
  filters: InvoiceListFilters
  clientOptions: ClientOption[]
  canDelete: boolean
  readOnly?: boolean
}>()

const { t } = useT()
const { formatCurrency } = useNumberFormat()
const { formatDate } = useDateFormat()
const { canExport } = useCanExport()

const invoiceDeletion = useRowDeleteConfirmation<InvoiceRow>({
  url: (invoice) => `/invoices/${invoice.id}`,
  visit: { preserveScroll: true },
})

function handlePageChange(newPage: number) {
  router.get(
    '/invoices',
    {
      q: props.filters.q || undefined,
      status: props.filters.status || undefined,
      kind: props.filters.kind || undefined,
      clientId: props.filters.clientId || undefined,
      issuedFrom: props.filters.issuedFrom || undefined,
      issuedTo: props.filters.issuedTo || undefined,
      sort: props.filters.sort,
      direction: props.filters.direction,
      page: newPage,
      perPage: props.filters.perPage,
    },
    { preserveScroll: true, preserveState: true, replace: true }
  )
}

function formatTotal(invoice: InvoiceRow): string {
  return formatCurrency(invoice.total, { currency: invoice.currency })
}
</script>

<template>
  <Head :title="t('invoices.title')" />

  <div class="mx-auto w-full max-w-6xl px-6 py-10 sm:px-8">
    <div class="mb-6 flex items-center justify-between">
      <div>
        <BaseHeading level="1">{{ t('invoices.title') }}</BaseHeading>
        <p class="mt-1 text-sm text-fg-muted">
          {{ t('invoices.count', { count: String(invoices.meta.total) }) }}
        </p>
      </div>
      <div class="flex items-center gap-3">
        <InvoicesExportDialog v-if="canExport" />
        <Link v-if="!readOnly" href="/invoices/new">
          <BaseButton variant="primary" size="sm" type="button">
            {{ t('invoices.add') }}
          </BaseButton>
        </Link>
      </div>
    </div>

    <BaseAlert v-if="readOnly" variant="warning" class="mb-6">
      {{ t('invoices.readOnlyNotice') }}
    </BaseAlert>

    <InvoiceListToolbar :filters="filters" :client-options="clientOptions" />

    <div v-if="invoices.data.length > 0" class="mt-6 space-y-3">
      <BaseCard v-for="invoice in invoices.data" :key="invoice.id">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-3">
              <p class="font-semibold text-fg">{{ invoice.number }}</p>
              <InvoiceStatusBadge :status="invoice.status" :kind="invoice.kind" />
              <BaseBadge v-if="invoice.reminderCount > 0" variant="warning">
                {{ t('invoices.reminders.badge', { count: String(invoice.reminderCount) }) }}
              </BaseBadge>
            </div>
            <div class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted">
              <span>{{ t(`invoices.kind.${invoice.kind}`) }}</span>
              <span>{{ invoice.clientName ?? t('invoices.noClient') }}</span>
              <span>{{ formatDate(invoice.issuedAt) }}</span>
            </div>
            <p class="mt-2 text-lg font-semibold text-fg">{{ formatTotal(invoice) }}</p>
          </div>

          <div class="flex shrink-0 gap-2">
            <Link :href="`/invoices/${invoice.id}`">
              <BaseButton type="button" variant="secondary" size="sm">
                {{ t('invoices.view') }}
              </BaseButton>
            </Link>
            <Link
              v-if="!readOnly && canEditInvoice(invoice)"
              :href="`/invoices/${invoice.id}/edit`"
            >
              <BaseButton type="button" variant="secondary" size="sm">
                {{ t('invoices.edit') }}
              </BaseButton>
            </Link>
            <BaseButton
              v-if="canDelete"
              type="button"
              variant="ghost"
              size="sm"
              @click="invoiceDeletion.ask(invoice)"
            >
              {{ t('invoices.delete') }}
            </BaseButton>
          </div>
        </div>
      </BaseCard>
    </div>

    <div v-else class="mt-8">
      <BaseEmptyState
        :title="t('invoices.empty.title')"
        :description="t('invoices.empty.description')"
        :action-label="readOnly ? undefined : t('invoices.add')"
        @action="router.visit('/invoices/new')"
      />
    </div>

    <div v-if="invoices.data.length > 0 && invoices.meta.lastPage > 1" class="mt-6">
      <BasePagination
        :page="invoices.meta.currentPage"
        :page-count="invoices.meta.lastPage"
        @update:page="handlePageChange"
      />
    </div>

    <BaseConfirmModal
      :open="invoiceDeletion.isOpen.value"
      :title="t('invoices.deleteConfirm.title')"
      :message="t('invoices.deleteConfirm.message')"
      :confirm-label="t('invoices.delete')"
      :cancel-label="t('invoices.form.cancel')"
      @update:open="invoiceDeletion.release()"
      @confirm="invoiceDeletion.confirm()"
    />
  </div>
</template>
