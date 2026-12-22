<script setup lang="ts">
import BaseCard from '~/components/base/BaseCard.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import InvoiceStatusBadge from '~/components/invoices/InvoiceStatusBadge.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { InvoiceRow } from '../../../shared/types/invoice'

defineProps<{
  invoices: InvoiceRow[]
}>()

const { t } = useT()
const { formatDate } = useDateFormat()
const { formatCurrency } = useNumberFormat()
</script>

<template>
  <BaseEmptyState v-if="invoices.length === 0" :title="t('owner.boats.show.invoices.emptyTitle')" />

  <div v-else class="flex flex-col gap-3">
    <BaseCard v-for="invoice in invoices" :key="invoice.id">
      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="text-sm font-semibold text-fg">{{ invoice.number }}</p>
          <p class="text-xs text-fg-muted">{{ formatDate(invoice.issuedAt) }}</p>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-sm font-medium text-fg">{{
            formatCurrency(invoice.total, { currency: invoice.currency })
          }}</span>
          <InvoiceStatusBadge :status="invoice.status" :kind="invoice.kind" />
        </div>
      </div>
    </BaseCard>
  </div>
</template>
