import { usePage } from '@inertiajs/vue3'
import { computed } from 'vue'
import type { SharedProps } from '~/composables/use_shared_props'
import { appBrandOf } from '~/utils/app_brand'

/** Nom et logo de l'application à l'écran : ceux de l'organisation en marque blanche (#1285). */
export function useAppBrand() {
  const page = usePage<SharedProps>()
  const brand = computed(() => appBrandOf(page))

  return {
    appName: computed(() => brand.value.name),
    logoUrl: computed(() => brand.value.logoUrl),
    hasCustomName: computed(() => brand.value.hasCustomName),
  }
}
