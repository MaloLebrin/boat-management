<script setup lang="ts">
import BaseCard from '~/components/base/BaseCard.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { useDateFormat } from '~/composables/use_date_format'
import type { BoatGenericEquipmentDetail } from '~/types/boat_show'

defineProps<{ item: BoatGenericEquipmentDetail }>()

const { t } = useT()
const { organizationCurrency } = useNumberFormat()
const { formatDate } = useDateFormat()
</script>

<template>
  <BaseCard padded>
    <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <dt class="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {{ t('boats.genericEquipmentShow.fields.category') }}
        </dt>
        <dd class="mt-1 text-sm text-fg">
          {{ t(`boats.equipmentAddModal.categories.${item.category}`) }}
        </dd>
      </div>
      <div v-if="item.brand">
        <dt class="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {{ t('boats.genericEquipmentShow.fields.brand') }}
        </dt>
        <dd class="mt-1 text-sm text-fg">{{ item.brand }}</dd>
      </div>
      <div v-if="item.model">
        <dt class="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {{ t('boats.genericEquipmentShow.fields.model') }}
        </dt>
        <dd class="mt-1 text-sm text-fg">{{ item.model }}</dd>
      </div>
      <div v-if="item.quantity !== null">
        <dt class="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {{ t('boats.genericEquipment.quantity') }}
        </dt>
        <dd class="mt-1 text-sm text-fg">{{ item.quantity }}</dd>
      </div>
      <div v-if="item.purchasePrice !== null">
        <dt class="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {{ t('equipment.purchasePrice.label', { currency: organizationCurrency }) }}
        </dt>
        <dd class="mt-1 text-sm text-fg">{{ item.purchasePrice }}</dd>
      </div>
      <div v-if="item.purchasedAt">
        <dt class="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {{ t('equipment.purchasedAt.label') }}
        </dt>
        <dd class="mt-1 text-sm text-fg">{{ formatDate(item.purchasedAt) }}</dd>
      </div>
    </dl>

    <div v-if="item.notes" class="mt-6 border-t border-border pt-4">
      <p class="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
        {{ t('equipment.notes.label') }}
      </p>
      <p class="mt-1 whitespace-pre-line text-sm text-fg-muted">{{ item.notes }}</p>
    </div>
  </BaseCard>
</template>
