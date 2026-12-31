<script setup lang="ts">
import { computed } from 'vue'
import BaseStatCard from '~/components/base/BaseStatCard.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_DATA_TRANSFER_KINDS, type AdminDataTransfersSummary } from '#shared/types/admin'

/** Échecs et blocages, quels que soient les filtres (#1365). */
const props = defineProps<{
  summary: AdminDataTransfersSummary
}>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

const cards = computed(() =>
  ADMIN_DATA_TRANSFER_KINDS.flatMap((kind) =>
    (['failed', 'stalled'] as const).map((state) => ({
      key: `${kind}-${state}`,
      label: t(`admin.dataTransfers.overview.${kind}.${state}`),
      value: formatNumber(props.summary[kind][state]),
      tone: props.summary[kind][state] > 0 ? ('warning' as const) : ('neutral' as const),
    }))
  )
)
</script>

<template>
  <section
    :aria-label="t('admin.dataTransfers.overview.label')"
    class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
    data-testid="admin-data-transfers-overview"
  >
    <BaseStatCard
      v-for="card in cards"
      :key="card.key"
      :label="card.label"
      :value="card.value"
      :tone="card.tone"
      :data-testid="`admin-data-transfers-stat-${card.key}`"
    />
  </section>
</template>
