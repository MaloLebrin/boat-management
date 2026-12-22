import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import transmit from '@adonisjs/transmit/services/main'

/**
 * Transmit passe `channel` tel quel à l'autorisation, qui plante (500) sur tout
 * ce qui n'est pas une chaîne (#1198). Même réponse que pour un canal refusé :
 * 400. La garde est posée sur la route, donc après Shield et l'authentification.
 */
function requireChannel(ctx: HttpContext, next: NextFn) {
  const channel: unknown = ctx.request.input('channel')
  if (typeof channel !== 'string' || channel.trim() === '') return ctx.response.badRequest()
  return next()
}

/**
 * Transmit lève une exception (500) sans `uid` et prendrait un tableau ou un
 * objet pour identifiant du flux (#1245). La route est ouverte aux anonymes.
 */
function requireUid(ctx: HttpContext, next: NextFn) {
  const uid: unknown = ctx.request.input('uid')
  if (typeof uid !== 'string' || uid.trim() === '') return ctx.response.badRequest()
  return next()
}

transmit.registerRoutes((route) => {
  if (route.getPattern() === '__transmit/events') route.use(requireUid)
  if (route.getPattern() === '__transmit/subscribe') route.use(requireChannel)
})

transmit.authorize<{ userId: string }>(
  'notifications/:userId',
  (ctx: HttpContext, { userId }: { userId: string }) => {
    return ctx.auth.user?.id === Number(userId)
  }
)
