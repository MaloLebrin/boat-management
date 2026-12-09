import FeatureFlagService from '#services/feature_flag_service'
import { toFeatureFlagDetail, toFeatureFlagListItem } from '#transformers/feature_flag_transformer'
import { featureFlagOverrideValidator, featureFlagStateValidator } from '#validators/feature_flag'
import type { FeatureFlagShowProps, FeatureFlagsIndexProps } from '#shared/types/feature_flag'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : feature flags (#1104). Monté derrière
 * `middleware.platformAdmin()` — 404 pour tout autre visiteur. Les erreurs
 * métier (flag inconnu, organisation absente) sont des `DomainError`
 * traduites par le handler global.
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
  async update({ request, response, session, auth, i18n, params }: HttpContext) {
    const { enabled } = await request.validateUsing(featureFlagStateValidator)
    await this.featureFlagService.setGlobal(params.flag, enabled, auth.getUserOrFail())
    session.flash('success', i18n.t('flash.featureFlags.globalUpdated'))
    return response.redirect().back()
  }

  async storeOverride({ request, response, session, auth, i18n, params }: HttpContext) {
    const { organizationId, enabled } = await request.validateUsing(featureFlagOverrideValidator)
    await this.featureFlagService.setOverride(
      params.flag,
      organizationId,
      enabled,
      auth.getUserOrFail()
    )
    session.flash('success', i18n.t('flash.featureFlags.overrideSaved'))
    return response.redirect().back()
  }

  async destroyOverride({ response, session, auth, i18n, params }: HttpContext) {
    await this.featureFlagService.removeOverride(
      params.flag,
      Number(params.organizationId),
      auth.getUserOrFail()
    )
    session.flash('success', i18n.t('flash.featureFlags.overrideRemoved'))
    return response.redirect().back()
  }
}
