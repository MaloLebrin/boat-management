import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import limiter from '@adonisjs/limiter/services/main'
import { API_RATE_LIMIT_PER_MINUTE } from '#shared/constants/public_api'

/**
 * Compteur par IP de `/api/v1` (#873), **avant** la vérification du jeton :
 * borne la devinette de jetons, et chaque vérification coûte une lecture et
 * une écriture en base. Deux fois le budget d'un jeton, parce que plusieurs
 * intégrations d'une même marina sortent souvent par la même IP.
 *
 * Middleware plutôt que `limiter.define` : ce dernier pose `X-RateLimit-*` au
 * retour de la requête et écraserait ceux du compteur par jeton, le seul
 * qu'une intégration doive lire. Au-delà, `E_TOO_MANY_REQUESTS` est rendu en
 * 429 JSON par le handler (`/api/**`).
 */
export default class ApiV1IpThrottleMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    await limiter
      .use({ requests: API_RATE_LIMIT_PER_MINUTE * 2, duration: '1 minute' })
      .consume(`api_v1_ip_${ctx.request.ip()}`)
    return next()
  }
}
