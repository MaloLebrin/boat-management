<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { useT } from '~/composables/use_t'
import BaseModal from '~/components/base/BaseModal.vue'
import SimulatorLeadForm from '~/components/marketing/simulator/SimulatorLeadForm.vue'
import type { SimulatorBoatInput, SimulatorCostBreakdown } from '../../../../shared/types/simulator'

interface Props {
  open: boolean
  input: SimulatorBoatInput
  breakdown: SimulatorCostBreakdown
}

const props = defineProps<Props>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void }>()
const emailSubmitted = defineModel<boolean>('emailSubmitted', { default: false })

const { t } = useT()

/** Même parcours que le bouton de `SimulatorCtaCard` : le bateau passe par la session. */
function createAccount() {
  router.post('/simulator/session', { ...props.input }, { preserveScroll: false })
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('simulator.exit_intent_title')"
    :subtitle="t('simulator.exit_intent_subtitle')"
    :close-label="t('common.close')"
    size="md"
    @update:open="emit('update:open', $event)"
  >
    <!-- CTA principal : coral intentionnel (hors design system app) -->
    <button
      type="button"
      class="w-full rounded-xl bg-coral-500 px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-coral-600"
      data-testid="exit-intent-signup"
      @click="createAccount"
    >
      {{ t('simulator.cta_button') }}
    </button>

    <div class="my-6 flex items-center gap-3">
      <hr class="flex-1 border-border" />
      <span class="text-xs text-fg-subtle">{{ t('simulator.cta_or_divider') }}</span>
      <hr class="flex-1 border-border" />
    </div>

    <SimulatorLeadForm v-model:submitted="emailSubmitted" :input="input" :breakdown="breakdown" />
  </BaseModal>
</template>
