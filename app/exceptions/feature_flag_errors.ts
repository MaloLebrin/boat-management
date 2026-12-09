import { DomainError } from '#exceptions/domain_error'
import { ADMIN_FEATURE_FLAGS_PATH } from '#shared/constants/feature_flags'
import type { FeatureFlagKey } from '#shared/types/feature_flag'

/**
 * Erreurs métier des feature flags (#1104). Toutes étendent `DomainError` :
 * le service ou le middleware les lève, le handler global flashe et redirige.
 */

/** Clé de flag absente de `FEATURE_FLAG_KEYS` (URL forgée, flag retiré du code). */
export class UnknownFeatureFlagError extends DomainError {
  name = 'UnknownFeatureFlagError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.featureFlags.unknownFlag'
  readonly redirectTo = ADMIN_FEATURE_FLAGS_PATH
}

/** L'organisation d'une exception n'existe pas (ou plus). */
export class FeatureFlagOrganizationNotFoundError extends DomainError {
  name = 'FeatureFlagOrganizationNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.featureFlags.organizationNotFound'
}

/** Il n'y a pas d'exception à retirer pour cette organisation. */
export class FeatureFlagOverrideNotFoundError extends DomainError {
  name = 'FeatureFlagOverrideNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.featureFlags.overrideNotFound'
}

/**
 * La fonctionnalité est coupée pour l'organisation de l'appelant : une écriture
 * (ou le job en file) l'obtient. Pas d'upsell — ce n'est pas une question de plan.
 */
export class FeatureUnavailableError extends DomainError {
  name = 'FeatureUnavailableError'
  readonly kind = 'forbidden'
  readonly flashKey = 'flash.featureFlags.unavailable'

  constructor(readonly flag: FeatureFlagKey) {
    super(`Feature "${flag}" is unavailable`)
  }
}
