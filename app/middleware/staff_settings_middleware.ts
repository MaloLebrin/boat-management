import OrganizationPolicy from '#policies/organization_policy'
import { boatOwnerPortalRedirect } from '#utils/staff_route_guard'
import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Garde des onglets « organisation » des réglages (#1188) :
 * `middleware.staffSettings()`, policy `OrganizationPolicy.accessOrganizationSettings`.
 *
 * Posée sur le groupe de routes plutôt que dans chaque contrôleur (`Settings`,
 * `Billing`, `CsvImport`, `DataExports`, `AuditLogs`, `ApiTokens`, `Tags`…) :
 * une route ajoutée au groupe est gardée d'office. Un refus :
 * - **en lecture** (GET/HEAD) renvoie un `boat_owner` sur son portail
 *   `/owner/boats`, comme les autres pages staff (`boatOwnerPortalRedirect`,
 *   #396) — une page 403 serait une impasse pour un rôle qui a toujours une
 *   destination. Sans organisation, il n'y a pas de portail : 404.
 * - **en écriture** passe par `authorize()` : réponse Bouncer habituelle
 *   (403 en JSON, flash + retour sur un formulaire Inertia).
 *
 * À monter **après** `middleware.auth()`.
 */
export default class StaffSettingsMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const policy = ctx.bouncer.with(OrganizationPolicy)
    if (await policy.allows('accessOrganizationSettings')) return next()

    const method = ctx.request.method()
    if (method === 'GET' || method === 'HEAD') {
      const portal = await boatOwnerPortalRedirect(ctx.auth.getUserOrFail())
      if (portal) return ctx.response.redirect(portal)
      throw new Exception('Not found', { status: 404, code: 'E_STAFF_SETTINGS_ONLY' })
    }

    await policy.authorize('accessOrganizationSettings')
    return next()
  }
}
