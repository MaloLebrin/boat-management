<script setup lang="ts">
import { useForm, usePage } from '@inertiajs/vue3'
import { useT } from '~/composables/use_t'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCheckbox from '~/components/base/BaseCheckbox.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import type { SimulatorBoatInput, SimulatorCostBreakdown } from '../../../../shared/types/simulator'

/**
 * Envoi du rapport par e-mail, partagé par la carte sous le résultat et la
 * fenêtre de départ. `submitted` remonte à la page : un envoi depuis l'une vaut
 * pour l'autre.
 *
 * Le rapport est recalculé depuis ces données : tout choix qui entre dans
 * `computeSimulatorCosts` doit y figurer (#1277). L'année et la catégorie servent à
 * créer le bateau depuis le lien de l'e-mail (#1314).
 */
const props = defineProps<{
  input: SimulatorBoatInput
  breakdown: SimulatorCostBreakdown
}>()
const submitted = defineModel<boolean>('submitted', { default: false })

const { t } = useT()
const page = usePage<{ locale?: string }>()

const form = useForm({
  email: '',
  boatType: props.input.boatType,
  lengthM: props.input.lengthM,
  yearBuilt: props.input.yearBuilt,
  navigationCategory: props.input.navigationCategory,
  hullWear: props.input.hullWear,
  engineWear: props.input.engineWear,
  safetyWear: props.input.safetyWear,
  riggingWear: props.input.riggingWear,
  winteringZone: props.input.winteringZone,
  totalMin: props.breakdown.totalMin,
  totalMax: props.breakdown.totalMax,
  locale: page.props.locale ?? 'fr',
  followUpConsent: false,
})

function submit() {
  form.post('/simulator/lead', {
    preserveScroll: true,
    onSuccess: () => {
      submitted.value = true
    },
  })
}
</script>

<template>
  <p v-if="submitted" class="text-center text-sm font-medium text-success" role="status">
    {{ t('simulator.cta_email_success') }}
    <template v-if="form.followUpConsent">{{ t('simulator.cta_email_success_confirm') }}</template>
  </p>
  <div v-else>
    <p class="mb-3 text-center text-sm font-medium text-fg">
      {{ t('simulator.cta_email_title') }}
    </p>
    <form @submit.prevent="submit">
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <BaseInput
            type="email"
            name="email"
            :aria-label="t('simulator.cta_email_title')"
            autocomplete="email"
            :placeholder="t('simulator.cta_email_placeholder')"
            :model-value="form.email"
            :error="form.errors.email"
            @update:model-value="form.email = $event"
          />
        </div>
        <BaseButton type="submit" variant="secondary" size="md" :disabled="form.processing">
          {{ t('simulator.cta_email_button') }}
        </BaseButton>
      </div>
      <BaseCheckbox v-model="form.followUpConsent" name="followUpConsent" class="mt-3 text-left">
        {{ t('simulator.cta_email_consent') }}
      </BaseCheckbox>
    </form>
    <p class="mt-2 text-center text-xs text-fg-subtle">
      {{ t('simulator.cta_email_rgpd') }}
    </p>
  </div>
</template>
