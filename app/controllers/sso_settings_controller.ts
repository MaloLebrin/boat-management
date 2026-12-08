import OrganizationPolicy from '#policies/organization_policy'
import OrganizationService from '#services/organization_service'
import SsoService from '#services/sso_service'
import { organizationSsoSettingsValidator } from '#validators/sso'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/** Réglages SSO de l'organisation (`/settings/org`, #874) — `organization.manage`. */
@inject()
export default class SsoSettingsController {
  constructor(
    private ssoService: SsoService,
    private organizationService: OrganizationService
  ) {}

  async update({ auth, bouncer, request, response, session, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    await bouncer.with(OrganizationPolicy).authorize('manageOrganization')
    const organization = await this.organizationService.loadForUser(user)

    const { domain, autoSignup } = await request.validateUsing(organizationSsoSettingsValidator)
    await this.ssoService.updateSettings(organization, user, {
      domain: domain ?? null,
      autoSignup: autoSignup ?? false,
    })

    session.flash('success', i18n.t('flash.sso.settingsSaved'))
    return response.redirect().back()
  }
}
