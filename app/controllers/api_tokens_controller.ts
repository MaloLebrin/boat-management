import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import OrganizationPolicy from '#policies/organization_policy'
import ApiTokenService, { expirationToDays } from '#services/api_token_service'
import OrganizationService from '#services/organization_service'
import QuotaService from '#services/quota_service'
import { createApiTokenValidator } from '#validators/api_token'
import { BILLING_SETTINGS_PATH } from '#shared/constants/billing'
import { API_TOKEN_SECRET_FLASH_KEY } from '#shared/constants/public_api'

/**
 * Jetons de l'API publique (`/settings/api`, #873) — admin seul
 * (`api.manage`), plan Entreprise (`canUseApi`). Un plan inférieur est renvoyé
 * vers l'abonnement, comme pour les exports.
 */
@inject()
export default class ApiTokensController {
  constructor(
    private apiTokenService: ApiTokenService,
    private organizationService: OrganizationService,
    private quotaService: QuotaService
  ) {}

  async index({ inertia, auth, bouncer, response, session }: HttpContext) {
    const user = await auth.authenticate()
    await bouncer.with(OrganizationPolicy).authorize('manageApi')
    await this.organizationService.loadForUser(user)
    if (!this.quotaService.canUseApi(user.organization)) {
      return response.redirect(BILLING_SETTINGS_PATH)
    }

    const props = await this.apiTokenService.settingsProps(
      user.organization.id,
      session.flashMessages.get(API_TOKEN_SECRET_FLASH_KEY)
    )
    return inertia.render('settings/api', props)
  }

  async store({ auth, bouncer, request, response, session, i18n }: HttpContext) {
    const user = await auth.authenticate()
    await bouncer.with(OrganizationPolicy).authorize('manageApi')
    await this.organizationService.loadForUser(user)
    this.quotaService.assertCanUseApi(user.organization)

    const payload = await request.validateUsing(createApiTokenValidator)
    const created = await this.apiTokenService.create(user.organization, user, {
      name: payload.name,
      scopes: payload.scopes,
      expiresInDays: expirationToDays(payload.expiresIn),
    })

    session.flash(API_TOKEN_SECRET_FLASH_KEY, created)
    session.flash('success', i18n.t('flash.api.tokenCreated'))
    return response.redirect().back()
  }

  async destroy({ auth, bouncer, params, response, session, i18n }: HttpContext) {
    const user = await auth.authenticate()
    await bouncer.with(OrganizationPolicy).authorize('manageApi')
    await this.organizationService.loadForUser(user)
    this.quotaService.assertCanUseApi(user.organization)

    await this.apiTokenService.revoke(user.organization, user, Number(params.id))
    session.flash('success', i18n.t('flash.api.tokenRevoked'))
    return response.redirect().back()
  }
}
