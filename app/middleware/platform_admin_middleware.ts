import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Garde du back-office plateforme `/admin/*` (#1104).
 *
 * Tout autre visiteur reçoit un **404**, anonyme compris : on ne confirme pas
 * l'existence du back-office, et un redirect vers `/login` en révélerait la
 * présence. Pour la même raison, ce middleware se monte **sans**
 * `middleware.auth()` devant lui.
 *
 * « Admin plateforme » (`users.is_platform_admin`) n'a rien à voir avec
 * « admin d'organisation » (rôle `admin`) : un admin d'organisation reçoit un 404.
 */
export default class PlatformAdminMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    await ctx.auth.check()

    if (!ctx.auth.user?.isPlatformAdmin) {
      throw new Exception('Not found', { status: 404, code: 'E_PLATFORM_ADMIN_ONLY' })
    }

    return next()
  }
}
