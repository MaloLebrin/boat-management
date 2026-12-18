import AdminImpersonationService from '#services/admin_impersonation_service'
import { ADMIN_USERS_PATH } from '#shared/constants/admin'
import type { PlatformAdminActor } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Impersonation en lecture seule d'un compte (#1141). Monté derrière
 * `middleware.platformAdmin()` : pendant l'impersonation, seul
 * `DELETE /admin/impersonation` garde l'admin dans `ctx.auth` (voir
 * `ImpersonationMiddleware`) — le démarrage, lui, répond 404 : pas
 * d'impersonation imbriquée. Les refus sont des `DomainError`.
 */
@inject()
export default class AdminImpersonationsController {
  constructor(private impersonationService: AdminImpersonationService) {}

  async store(ctx: HttpContext) {
    const admin = ctx.auth.getUserOrFail()
    await this.impersonationService.start(
      Number(ctx.params.id),
      admin,
      this.#actor(ctx),
      ctx.session
    )
    return ctx.response.redirect().withQs(false).toPath('/dashboard')
  }

  async destroy(ctx: HttpContext) {
    const targetUserId = await this.impersonationService.stop(this.#actor(ctx), ctx.session)
    ctx.session.flash('success', ctx.i18n.t('flash.admin.impersonation.stopped'))
    return ctx.response.redirect().withQs(false).toPath(`${ADMIN_USERS_PATH}/${targetUserId}`)
  }

  #actor({ auth, request }: HttpContext): PlatformAdminActor {
    return { userId: auth.getUserOrFail().id, ipAddress: request.ip() }
  }
}
