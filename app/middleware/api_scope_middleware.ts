import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { ApiTokenScope, ApiV1AuthErrorBody } from '#shared/types/public_api'

/**
 * Portée exigée par une route de `/api/v1` (#873). Posé **après**
 * `apiToken()` : 403 `insufficient_scope` si le jeton ne la porte pas.
 */
export default class ApiScopeMiddleware {
  async handle(ctx: HttpContext, next: NextFn, options: { scope: ApiTokenScope }) {
    if (!ctx.apiToken.allows(options.scope)) {
      const body: ApiV1AuthErrorBody = {
        error: 'insufficient_scope',
        message: ctx.i18n.t('flash.api.insufficientScope', { scope: options.scope }),
      }
      return ctx.response
        .status(403)
        .header(
          'WWW-Authenticate',
          `Bearer realm="api", error="insufficient_scope", scope="${options.scope}"`
        )
        .json(body)
    }
    return next()
  }
}
