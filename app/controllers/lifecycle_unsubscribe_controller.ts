import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import NotificationPreferenceService from '#services/notification_preference_service'

/**
 * Désinscription des conseils et relances (#1318) : jeton signé, sans session.
 * Le GET n'est qu'une page de confirmation, les antivirus de messagerie
 * suivent les liens. Le POST vient de cette page ou du bouton « Se désabonner »
 * d'une messagerie, qui n'attend qu'une réponse 200.
 */
@inject()
export default class LifecycleUnsubscribeController {
  constructor(private preferences: NotificationPreferenceService) {}

  async show({ inertia, response, params }: HttpContext) {
    const user = await this.preferences.resolveLifecycleUnsubscribeToken(String(params.token))
    if (!user) return response.notFound()
    return inertia.render('notifications/lifecycle_unsubscribe', {
      action: `/emails/lifecycle/unsubscribe/${params.token}`,
      done: false,
    })
  }

  async store({ inertia, response, params }: HttpContext) {
    const user = await this.preferences.resolveLifecycleUnsubscribeToken(String(params.token))
    if (!user) return response.notFound()
    await this.preferences.unsubscribeLifecycle(user)
    return inertia.render('notifications/lifecycle_unsubscribe', {
      action: `/emails/lifecycle/unsubscribe/${params.token}`,
      done: true,
    })
  }
}
