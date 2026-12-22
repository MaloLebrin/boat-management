<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useForm } from '@inertiajs/vue3'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import BaseTextarea from '~/components/base/BaseTextarea.vue'
import { useNetworkStatus } from '~/composables/use_network_status'
import { useOfflineQueue } from '~/composables/use_offline_queue'
import { CREATE_FUEL_LOG_ACTION } from '#shared/constants/offline_queue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { useBoatOptions } from '~/composables/use_boat_options'
import { engineKindLabel, engineSerialSuffix, engineStrokeSuffix } from '~/utils/boat_enum_labels'
import { todayDateInputValue } from '~/utils/local_datetime'
import type { EngineFuel } from '#shared/constants/boats/boat_form_options'
import type { BoatShowDetail } from '~/types/boat_show'

const props = defineProps<{
  boat: BoatShowDetail
}>()

const emit = defineEmits<{
  close: []
}>()

const { t } = useT()
const { organizationCurrency } = useNumberFormat()
const { engineFuelOptions } = useBoatOptions()
const { isOnline } = useNetworkStatus()
const { enqueue } = useOfflineQueue()

const engineOptions = computed(() =>
  props.boat.engines.map((e) => ({
    value: String(e.id),
    label: `${engineKindLabel(t, e.kind) ?? e.kind}${e.brand ? ` — ${e.brand}` : ''}${e.model ? ` ${e.model}` : ''}${engineStrokeSuffix(t, e)}${engineSerialSuffix(t, e.serialNumber)}`,
  }))
)

const form = useForm({
  fueledAt: todayDateInputValue(),
  quantityLiters: '' as string | number,
  pricePerLiter: null as number | null,
  totalCost: null as number | null,
  boatEngineId: '' as string | number,
  fuelType: '' as EngineFuel | '',
  engineHoursAtFueling: null as number | null,
  supplier: '',
  notes: '',
})

/**
 * Carburant pré-rempli d'après le moteur choisi (#585) : on ne remplace la
 * valeur que si elle est vide ou porte encore une proposition — un carburant
 * saisi à la main reste maître, y compris sur une annexe qui ne tourne pas au
 * même carburant que le moteur sélectionné.
 */
const suggestedFuel = ref<EngineFuel | ''>('')

watch(
  () => form.boatEngineId,
  (engineId) => {
    if (form.fuelType !== '' && form.fuelType !== suggestedFuel.value) return
    const engine = props.boat.engines.find((e) => String(e.id) === String(engineId))
    const suggestion = (engine?.fuel ?? '') as EngineFuel | ''
    suggestedFuel.value = suggestion
    form.fuelType = suggestion
  }
)

function handleSubmit() {
  if (!isOnline.value) {
    enqueue({
      type: CREATE_FUEL_LOG_ACTION,
      url: `/boats/${props.boat.id}/fuel-logs`,
      method: 'post',
      payload: form.data(),
    })
    emit('close')
    return
  }

  form
    // Un select vide vaut « non précisé », pas la chaîne vide (#585).
    .transform((data) => ({ ...data, fuelType: data.fuelType || null }))
    .post(`/boats/${props.boat.id}/fuel-logs`, {
      preserveScroll: true,
      onSuccess: () => emit('close'),
    })
}
</script>

<template>
  <div class="rounded-lg border border-border bg-surface-elevated p-6 space-y-4">
    <h3 class="font-semibold text-fg">{{ t('fuel_logs.form.createTitle') }}</h3>

    <form @submit.prevent="handleSubmit">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <BaseInput
          v-model="form.fueledAt"
          type="date"
          id="fueledAt"
          name="fueledAt"
          :label="t('fuel_logs.fields.fueledAt')"
          :error="form.errors.fueledAt"
          required
        />

        <BaseInput
          :model-value="form.quantityLiters != null ? String(form.quantityLiters) : ''"
          type="number"
          id="quantityLiters"
          name="quantityLiters"
          step="0.001"
          min="0.001"
          :label="t('fuel_logs.fields.quantityLiters')"
          :error="form.errors.quantityLiters"
          required
          @update:model-value="form.quantityLiters = Number($event) || 0"
        />

        <BaseInput
          :model-value="form.pricePerLiter != null ? String(form.pricePerLiter) : ''"
          type="number"
          id="pricePerLiter"
          name="pricePerLiter"
          step="0.0001"
          min="0"
          :label="t('fuel_logs.fields.pricePerLiter', { currency: organizationCurrency })"
          :error="form.errors.pricePerLiter"
          @update:model-value="form.pricePerLiter = $event !== '' ? Number($event) : null"
        />

        <BaseInput
          :model-value="form.totalCost != null ? String(form.totalCost) : ''"
          type="number"
          id="totalCost"
          name="totalCost"
          step="0.01"
          min="0"
          :label="t('fuel_logs.fields.totalCost', { currency: organizationCurrency })"
          :error="form.errors.totalCost"
          @update:model-value="form.totalCost = $event !== '' ? Number($event) : null"
        />

        <!-- Engine -->
        <BaseSelect
          v-if="boat.engines.length > 0"
          v-model="form.boatEngineId"
          name="boatEngineId"
          :label="t('fuel_logs.fields.boatEngineId')"
          :options="engineOptions"
          :error="form.errors.boatEngineId"
          allow-empty
          :placeholder="t('fuel_logs.fields.noEngine')"
        />

        <BaseSelect
          v-model="form.fuelType"
          name="fuelType"
          :label="t('fuel_logs.fields.fuelType')"
          :options="engineFuelOptions"
          :error="form.errors.fuelType"
          allow-empty
          :placeholder="t('fuel_logs.fields.noFuelType')"
          :hint="suggestedFuel !== '' ? t('fuel_logs.fields.fuelTypeFromEngine') : undefined"
        />

        <BaseInput
          :model-value="form.engineHoursAtFueling != null ? String(form.engineHoursAtFueling) : ''"
          type="number"
          id="engineHoursAtFueling"
          name="engineHoursAtFueling"
          step="0.1"
          min="0"
          :label="t('fuel_logs.fields.engineHoursAtFueling')"
          :error="form.errors.engineHoursAtFueling"
          @update:model-value="form.engineHoursAtFueling = $event !== '' ? Number($event) : null"
        />

        <BaseInput
          v-model="form.supplier"
          type="text"
          id="supplier"
          name="supplier"
          maxlength="500"
          :class="boat.engines.length > 0 ? '' : 'sm:col-span-2'"
          :label="t('fuel_logs.fields.supplier')"
          :error="form.errors.supplier"
        />

        <BaseTextarea
          v-model="form.notes"
          name="notes"
          :label="t('fuel_logs.fields.notes')"
          :error="form.errors.notes"
          :rows="2"
          :maxlength="2000"
          compact
          class="sm:col-span-2"
        />
      </div>

      <div class="mt-4 flex items-center justify-end gap-3">
        <BaseButton type="button" variant="ghost" size="sm" @click="emit('close')">
          {{ t('fuel_logs.form.cancel') }}
        </BaseButton>
        <BaseButton type="submit" variant="primary" size="sm" :disabled="form.processing">
          {{ t('fuel_logs.form.submit') }}
        </BaseButton>
      </div>
    </form>
  </div>
</template>
