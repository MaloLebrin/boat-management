import { IMPERSONATION_MASKED_TOKEN } from '#shared/constants/impersonation'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Impersonation en lecture seule (#1141) : vrai quand un admin plateforme
 * consulte l'app au nom du compte de la requête. Les écrans qui montrent un
 * secret le masquent alors (voir `docs/domain/auth-acl.md`).
 */
export function isImpersonating(ctx: Pick<HttpContext, 'impersonation'>): boolean {
  return ctx.impersonation !== undefined
}

/**
 * Masque le dernier segment d'une URL secrète (`/pay/<jeton>`,
 * `/calendar/<jeton>.ics`), extension conservée.
 */
export function maskUrlToken(url: string): string {
  return url.replace(/\/[^/]+?(\.[a-z]+)?$/i, `/${IMPERSONATION_MASKED_TOKEN}$1`)
}
