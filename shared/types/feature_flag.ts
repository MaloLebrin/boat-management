/**
 * Feature flags pilotés depuis le back-office plateforme (#1104).
 *
 * La liste des flags est déclarée **dans le code** (`FEATURE_FLAGS`,
 * `shared/constants/feature_flags.ts`) : la base ne stocke que l'état. Ajouter
 * un flag = ajouter sa clé ici, puis sa déclaration (le typage l'impose) et son
 * libellé dans `featureFlags.json`.
 */
export const FEATURE_FLAG_KEYS = ['csvImport', 'tags'] as const

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number]

export function isFeatureFlagKey(value: unknown): value is FeatureFlagKey {
  return typeof value === 'string' && (FEATURE_FLAG_KEYS as readonly string[]).includes(value)
}

/** Déclaration d'un flag dans le code. */
export interface FeatureFlagDefinition {
  /** Valeur appliquée tant qu'aucun admin plateforme n'a tranché. */
  readonly defaultEnabled: boolean
}

/** Ligne de la liste `/admin/feature-flags`. */
export interface FeatureFlagListItem {
  key: FeatureFlagKey
  label: string
  description: string
  defaultEnabled: boolean
  /** `null` : aucun état global enregistré, le défaut du code s'applique. */
  globalEnabled: boolean | null
  /** État résolu sans exception d'organisation (global, sinon défaut). */
  effectiveEnabled: boolean
  overrideCount: number
  /** Exceptions « forcé actif » : elles survivent à une coupure globale. */
  forcedOnCount: number
}

/** Exception d'organisation, telle que l'affiche le détail d'un flag. */
export interface FeatureFlagOverrideItem {
  organizationId: number
  organizationName: string
  enabled: boolean
  updatedByEmail: string | null
  updatedAt: string
}

export interface FeatureFlagDetail extends FeatureFlagListItem {
  overrides: FeatureFlagOverrideItem[]
}

/** Résultat de la recherche d'organisation du détail d'un flag. */
export interface FeatureFlagOrganizationOption {
  id: number
  name: string
}

export interface FeatureFlagsIndexProps {
  flags: FeatureFlagListItem[]
}

export interface FeatureFlagShowProps {
  flag: FeatureFlagDetail
  /** Vide tant qu'aucune recherche n'est lancée (`?q=`). */
  organizationResults: FeatureFlagOrganizationOption[]
  query: string
}

/** Prop partagée `featureFlags` : les clés **actives** pour l'organisation courante. */
export type FeatureFlagsSharedProps = FeatureFlagKey[]
