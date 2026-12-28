<script lang="ts">
import PublicLayout from '~/layouts/public.vue'
export default { layout: PublicLayout }
</script>

<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3'
import { useT } from '~/composables/use_t'
import SimulatorCtaCard from '~/components/marketing/simulator/SimulatorCtaCard.vue'
import SimulatorResultCard from '~/components/marketing/simulator/SimulatorResultCard.vue'
import { marketingPath, toAppLocale } from '../../../shared/helpers/locale_path'
import type { SimulatorBoatInput, SimulatorCostBreakdown } from '../../../shared/types/simulator'

/**
 * Le bateau d'un e-mail du simulateur, proposé à un compte existant (#1314).
 * `SimulatorCtaCard` porte le bouton et, plan complet, l'offre supérieure.
 */
defineProps<{
  input: SimulatorBoatInput
  breakdown: SimulatorCostBreakdown
  canAddBoat: boolean
}>()

const { t, locale } = useT()

function restart() {
  router.visit(marketingPath('simulator', toAppLocale(locale.value)))
}
</script>

<template>
  <Head :title="t('simulator.cta_add_boat_button')">
    <meta name="robots" content="noindex" />
  </Head>

  <section class="bg-surface px-6 py-12 lg:py-16">
    <div class="mx-auto max-w-2xl">
      <h1 class="sr-only">{{ t('simulator.cta_add_boat_button') }}</h1>
      <div class="rounded-2xl border border-border bg-surface-elevated p-6 shadow-lg lg:p-8">
        <SimulatorResultCard :breakdown="breakdown" :input="input" @restart="restart" />
        <SimulatorCtaCard
          :input="input"
          :breakdown="breakdown"
          :can-add-boat="canAddBoat"
          is-authenticated
        />
      </div>
    </div>
  </section>
</template>
