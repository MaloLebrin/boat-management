import type { FeatureFlagState } from '#services/feature_flag_service'
import type {
  FeatureFlagDetail,
  FeatureFlagListItem,
  FeatureFlagOverrideItem,
} from '#shared/types/feature_flag'
import type FeatureFlagOverride from '#models/feature_flag_override'
import type { I18n } from '@adonisjs/i18n'

/**
 * Libellés et descriptions des flags : namespace `featureFlags`, lu côté
 * serveur uniquement (jamais dans `appT`) pour ne pas divulguer au navigateur
 * d'un client les features encore cachées.
 */
export function toFeatureFlagListItem(state: FeatureFlagState, i18n: I18n): FeatureFlagListItem {
  return {
    key: state.key,
    label: i18n.t(`featureFlags.flags.${state.key}.label`),
    description: i18n.t(`featureFlags.flags.${state.key}.description`),
    defaultEnabled: state.defaultEnabled,
    globalEnabled: state.globalEnabled,
    effectiveEnabled: state.globalEnabled ?? state.defaultEnabled,
    overrideCount: state.overrides.length,
    forcedOnCount: state.overrides.filter((override) => override.enabled).length,
  }
}

function toOverrideItem(override: FeatureFlagOverride): FeatureFlagOverrideItem {
  return {
    organizationId: override.organizationId,
    organizationName: override.organization?.name ?? `#${override.organizationId}`,
    enabled: override.enabled,
    updatedByEmail: override.updater?.email ?? null,
    updatedAt: override.updatedAt.toISO() ?? '',
  }
}

export function toFeatureFlagDetail(state: FeatureFlagState, i18n: I18n): FeatureFlagDetail {
  return {
    ...toFeatureFlagListItem(state, i18n),
    overrides: state.overrides.map(toOverrideItem),
  }
}
