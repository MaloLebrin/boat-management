import FeatureFlagService from '#services/feature_flag_service'
import { toFeatureFlagDetail, toFeatureFlagListItem } from '#transformers/feature_flag_transformer'
import { featureFlagOverrideValidator, featureFlagStateValidator } from '#validators/feature_flag'
import type { FeatureFlagShowProps, FeatureFlagsIndexProps } from '#shared/types/feature_flag'
import type { PlatformAdminActor } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : feature flags (#1104). Monté derrière
 * `middleware.platformAdmin()` — 404 pour tout autre visiteur. Les erreurs
 * métier (flag inconnu, organisation absente) sont des `DomainError`
 * traduites par le handler global. Chaque écriture est consignée au journal
 * des actions admin (#1127) avec l'auteur et l'IP de la requête.
 */
@inject()
export default class AdminFeatureFlagsController {
  constructor(private featureFlagService: FeatureFlagService) {}

  async index({ inertia, i18n }: HttpContext) {
    const states = await this.featureFlagService.listStates()
    const props: FeatureFlagsIndexProps = {
      flags: states.map((state) => toFeatureFlagListItem(state, i18n)),
    }
    return inertia.render('admin/feature_flags/index', props)
  }

  async show({ inertia, i18n, params, request }: HttpContext) {
    const state = await this.featureFlagService.getState(params.flag)
    const qs = request.qs()
    const query = typeof qs.q === 'string' ? qs.q.trim().slice(0, 100) : ''
    const props: FeatureFlagShowProps = {
      flag: toFeatureFlagDetail(state, i18n),
      organizationResults: await this.featureFlagService.searchOrganizations(query),
      query,
    }
    return inertia.render('admin/feature_flags/show', props)
  }

  /** État global : la confirmation se joue côté écran, avant cet appel. */
  async update(ctx: HttpContext) {
    const { request, response, session, i18n, params } = ctx
    const { enabled } = await request.validateUsing(featureFlagStateValidator)
    await this.featureFlagService.setGlobal(params.flag, enabled, this.#actor(ctx))
    session.flash('success', i18n.t('flash.featureFlags.globalUpdated'))
    return response.redirect().back()
  }

  async storeOverride(ctx: HttpContext) {
    const { request, response, session, i18n, params } = ctx
    const { organizationId, enabled } = await request.validateUsing(featureFlagOverrideValidator)
    await this.featureFlagService.setOverride(
      params.flag,
      organizationId,
      enabled,
      this.#actor(ctx)
    )
    session.flash('success', i18n.t('flash.featureFlags.overrideSaved'))
    return response.redirect().back()
  }

  async destroyOverride(ctx: HttpContext) {
    const { response, session, i18n, params } = ctx
    await this.featureFlagService.removeOverride(
      params.flag,
      Number(params.organizationId),
      this.#actor(ctx)
    )
    session.flash('success', i18n.t('flash.featureFlags.overrideRemoved'))
    return response.redirect().back()
  }

  #actor({ auth, request }: HttpContext): PlatformAdminActor {
    return { userId: auth.getUserOrFail().id, ipAddress: request.ip() }
  }
}
