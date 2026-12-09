import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { AccessToken } from '@adonisjs/auth/access_tokens'
import type Organization from '#models/organization'
import ApiTokenService from '#services/api_token_service'
import { PLAN_LIMITS } from '#shared/types/plan'
import type { ApiV1AuthErrorBody } from '#shared/types/public_api'

/**
 * Authentifie `/api/v1` (#873) : `Authorization: Bearer <jeton>` → jeton
 * d'organisation (`DbAccessTokensProvider`). Joue le rôle d'un guard `api` sans
 * en être un dans `config/auth.ts` — voir `docs/api/README.md` : la requête ne
 * porte ni session ni utilisateur, `ctx.apiOrganization` est ce que lisent les
 * controllers.
 *
 * - 401 : jeton absent, mal formé, inconnu, révoqué ou expiré (même réponse,
 *   on ne dit pas lequel) ;
 * - 403 `plan_not_allowed` : l'organisation n'est plus au plan Entreprise. Le
 *   jeton n'est pas supprimé : il redevient valide au retour du plan.
 */
@inject()
export default class ApiTokenMiddleware {
  constructor(private tokens: ApiTokenService) {}

  async handle(ctx: HttpContext, next: NextFn) {
    const verified = await this.tokens.verifyBearer(ctx.request.header('authorization'))
    if (!verified) {
      const body: ApiV1AuthErrorBody = {
        error: 'unauthorized',
        message: ctx.i18n.t('flash.api.unauthorized'),
      }
      return ctx.response.status(401).header('WWW-Authenticate', 'Bearer realm="api"').json(body)
    }

    if (!PLAN_LIMITS[verified.organization.plan].canUseApi) {
      const body: ApiV1AuthErrorBody = {
        error: 'plan_not_allowed',
        message: ctx.i18n.t('flash.api.planNotAllowed'),
      }
      return ctx.response.status(403).json(body)
    }

    ctx.apiOrganization = verified.organization
    ctx.apiToken = verified.token
    return next()
  }
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    /** Organisation du jeton de l'API publique (`ApiTokenMiddleware`). */
    apiOrganization: Organization
    /** Jeton de l'API publique en cours d'usage (`ApiTokenMiddleware`). */
    apiToken: AccessToken
  }
}
