import type { FeatureFlagDefinition, FeatureFlagKey } from '#shared/types/feature_flag'

/**
 * Déclaration des feature flags (#1104). Résolution, du plus fort au plus
 * faible : exception d'organisation > état global > `defaultEnabled`.
 *
 * Le type `Record<FeatureFlagKey, …>` oblige à déclarer chaque clé de
 * `FEATURE_FLAG_KEYS`. Un flag qui livre une feature déjà en production se
 * déclare `defaultEnabled: true` (on peut la couper en urgence) ; un flag qui
 * cache une feature à venir, `false` (on l'ouvre ensuite).
 */
export const FEATURE_FLAGS: Record<FeatureFlagKey, FeatureFlagDefinition> = {
  // Import CSV / Excel (#934) : les exports, eux, restent toujours disponibles.
  csvImport: { defaultEnabled: true },
  // Tags sur les objets de la flotte (épopée #1156) : actif depuis le premier
  // objet taggable (inventaire, #1163) ; reste un interrupteur d'urgence.
  tags: { defaultEnabled: true },
}

/** Page d'accueil du back-office plateforme. */
export const ADMIN_FEATURE_FLAGS_PATH = '/admin/feature-flags'

/** Nombre maximal d'organisations proposées par la recherche. */
export const FEATURE_FLAG_ORGANIZATION_SEARCH_LIMIT = 10
