import FeatureFlagService from '#services/feature_flag_service'
import { FeatureUnavailableError } from '#exceptions/feature_flag_errors'
import type { FeatureFlagKey } from '#shared/types/feature_flag'
import { Exception } from '@adonisjs/core/exceptions'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Garde de feature flag (#1104) : `middleware.requireFeature({ flag: 'csvImport' })`.
 *
 * Flag coupé pour l'organisation de l'appelant :
 * - **lecture** (GET/HEAD) : 404 — la page n'existe pas tant que la feature est
 *   cachée ;
 * - **écriture** : `FeatureUnavailableError`, que le handler traduit en flash +
 *   retour arrière. Pas d'upsell : ce n'est pas une question de plan.
 *
 * À monter **après** `middleware.auth()` : l'organisation vient de l'utilisateur
 * authentifié. La résolution lit la base à chaque requête (pas de cache de
 * process, voir `FeatureFlagService`).
 */
@inject()
export default class RequireFeatureMiddleware {
  constructor(private featureFlagService: FeatureFlagService) {}

  async handle(ctx: HttpContext, next: NextFn, options: { flag: FeatureFlagKey }) {
    const organizationId = ctx.auth.user?.organizationId ?? null

    if (await this.featureFlagService.isEnabled(options.flag, organizationId)) {
      return next()
    }

    const method = ctx.request.method()
    if (method === 'GET' || method === 'HEAD') {
      throw new Exception('Not found', { status: 404, code: 'E_FEATURE_DISABLED' })
    }
    throw new FeatureUnavailableError(options.flag)
  }
}
