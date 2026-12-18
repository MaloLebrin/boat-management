<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'

const { t } = useT()
const { formatDateLong } = useDateFormat()

const props = defineProps<{
  /** Fin de la période offerte (ISO). */
  endsAt: string
  canManageBilling: boolean
  loading?: boolean
}>()

const emit = defineEmits<{ openPortal: [] }>()

// Période offerte sans moyen de paiement (#1144) : sans carte à la fin de la
// remise, Stripe échoue à facturer, relance, puis annule — l'organisation
// repasse au plan gratuit. Le portail client est l'endroit où ajouter la carte.
const date = computed(() => formatDateLong(props.endsAt))
</script>

<template>
  <div
    class="rounded-lg border border-amber-100 bg-amber-50 p-4 text-sm text-amber-700"
    data-testid="free-period-banner"
  >
    <p class="font-semibold">{{ t('settings.billing.freePeriod.title', { date }) }}</p>
    <p class="mt-1">{{ t('settings.billing.freePeriod.body') }}</p>
    <div class="mt-3">
      <BaseButton
        v-if="canManageBilling"
        variant="primary"
        size="sm"
        :loading="loading"
        @click="emit('openPortal')"
      >
        {{ t('settings.billing.freePeriod.cta') }}
      </BaseButton>
      <p v-else>{{ t('settings.billing.freePeriod.adminOnly') }}</p>
    </div>
  </div>
</template>
