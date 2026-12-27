<script setup lang="ts">
import { computed, ref } from 'vue'
import { router } from '@inertiajs/vue3'
import { useT } from '~/composables/use_t'
import { useNumberFormat } from '~/composables/use_number_format'
import UpgradePlanModal from '~/components/base/UpgradePlanModal.vue'
import SimulatorLeadForm from '~/components/marketing/simulator/SimulatorLeadForm.vue'
import { PLAN_LIMITS } from '#shared/types/plan'
import type { SimulatorBoatInput, SimulatorCostBreakdown } from '../../../../shared/types/simulator'

interface Props {
  input: SimulatorBoatInput
  isAuthenticated: boolean
  canAddBoat: boolean
  breakdown: SimulatorCostBreakdown
}

const props = defineProps<Props>()
const emailSubmitted = defineModel<boolean>('emailSubmitted', { default: false })

const { t } = useT()
const { formatLength } = useNumberFormat()

// `10,5 m` en FR, `10.5 m` en EN — séparateur et espace inclus (#464), au lieu
// du `{length}m` collé qui rendait « Votre Voilier 10.5m » dans les deux langues.
const lengthLabel = computed(() => formatLength(props.input.lengthM))

const showUpgradeModal = ref(false)

const boatTypeLabels: Record<string, string> = {
  motorboat: 'simulator.boat_type_motorboat',
  sailboat: 'simulator.boat_type_sailboat',
  catamaran: 'simulator.boat_type_catamaran',
  rib: 'simulator.boat_type_rib',
}

/** Ce qu'apporte le compte gratuit : rien que le plan Starter n'offre réellement (#455). */
const ACCOUNT_BENEFITS = [
  { key: 'simulator.cta_benefit_boat', vars: undefined },
  { key: 'simulator.cta_benefit_maintenance', vars: undefined },
  {
    key: 'simulator.cta_benefit_free',
    vars: { count: String(PLAN_LIMITS.starter.maxBoats ?? 0) },
  },
] as const

function submit() {
  if (props.isAuthenticated && !props.canAddBoat) {
    showUpgradeModal.value = true
    return
  }
  // Copie à plat : une visite Inertia attend un objet de données indexable,
  // qu'une interface (`SimulatorBoatInput`) ne satisfait pas telle quelle.
  const payload = { ...props.input }
  if (props.isAuthenticated) {
    router.post('/boats/from-simulator', payload, { preserveScroll: false })
  } else {
    router.post('/simulator/session', payload, { preserveScroll: false })
  }
}
</script>

<template>
  <div class="mt-6 rounded-2xl border-2 border-coral-200 bg-coral-50 p-6 lg:p-8">
    <div class="text-center">
      <h3 class="font-display text-xl text-fg lg:text-2xl">
        <template v-if="isAuthenticated">
          {{
            t('simulator.cta_add_boat_title', {
              type: t(boatTypeLabels[input.boatType]),
              length: lengthLabel,
            })
          }}
        </template>
        <template v-else>
          {{
            t('simulator.cta_title', {
              type: t(boatTypeLabels[input.boatType]),
              length: lengthLabel,
            })
          }}
        </template>
      </h3>
      <p class="mt-2 text-sm text-fg-muted">
        {{ isAuthenticated ? t('simulator.cta_add_boat_subtitle') : t('simulator.cta_subtitle') }}
      </p>

      <ul
        v-if="!isAuthenticated"
        class="mx-auto mt-4 w-fit space-y-2 text-left text-sm text-fg"
        data-testid="account-benefits"
      >
        <li v-for="benefit in ACCOUNT_BENEFITS" :key="benefit.key" class="flex items-start gap-2">
          <svg
            class="mt-0.5 h-4 w-4 shrink-0 text-success"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="3"
            aria-hidden="true"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          {{ t(benefit.key, benefit.vars) }}
        </li>
      </ul>

      <!-- CTA principal : coral intentionnel (hors design system app) -->
      <button
        type="button"
        class="mt-6 w-full rounded-xl bg-coral-500 px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-coral-600"
        @click="submit"
      >
        {{ isAuthenticated ? t('simulator.cta_add_boat_button') : t('simulator.cta_button') }}
      </button>
    </div>

    <template v-if="!isAuthenticated">
      <div class="my-6 flex items-center gap-3">
        <hr class="flex-1 border-coral-200" />
        <span class="text-xs text-fg-subtle">{{ t('simulator.cta_or_divider') }}</span>
        <hr class="flex-1 border-coral-200" />
      </div>

      <SimulatorLeadForm v-model:submitted="emailSubmitted" :input="input" :breakdown="breakdown" />
    </template>
  </div>

  <UpgradePlanModal v-model:open="showUpgradeModal" feature="boats" />
</template>
