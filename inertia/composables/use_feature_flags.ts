import { computed } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'
import type { FeatureFlagKey } from '#shared/types/feature_flag'

/**
 * Feature flags actifs pour l'organisation courante (#1104).
 *
 * La prop partagée `featureFlags` ne contient que les clés **actives** : une
 * clé absente — flag coupé, inconnu ou caché — se lit `false`. Une exception
 * d'organisation est déjà résolue côté serveur.
 *
 * Lecture seule : le serveur reste l'autorité (`requireFeature` répond 404 ou
 * flash), ce composable ne sert qu'à ne pas proposer ce qui n'est pas ouvert.
 */
export function useFeatureFlags() {
  const shared = useSharedProps()
  const active = computed(() => new Set<string>(shared.value.featureFlags ?? []))

  function isEnabled(flag: FeatureFlagKey): boolean {
    return active.value.has(flag)
  }

  return { isEnabled, active }
}
