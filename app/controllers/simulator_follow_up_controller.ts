import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import SimulatorFollowUpService from '#services/simulator_follow_up_service'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'

/**
 * Confirmation et désinscription des relances du simulateur (#1314) : jeton signé,
 * sans session. Le GET n'est qu'une page qui demande, les antivirus de messagerie
 * suivent les liens. Le POST de désinscription vient aussi du bouton « Se
 * désabonner » d'une messagerie, qui n'attend qu'une réponse 200.
 */
@inject()
export default class SimulatorFollowUpController {
  constructor(
    private links: SimulatorLeadLinkService,
    private followUps: SimulatorFollowUpService
  ) {}

  async showConfirm(ctx: HttpContext) {
    const consent = await this.links.resolveConfirmToken(String(ctx.params.token))
    if (!consent || consent.withdrawnAt) return this.#notFound(ctx)
    return this.#render(ctx, 'confirm', consent.confirmedAt !== null)
  }

  async confirm(ctx: HttpContext) {
    const consent = await this.links.resolveConfirmToken(String(ctx.params.token))
    if (!consent || !(await this.followUps.confirm(consent))) return this.#notFound(ctx)
    return this.#render(ctx, 'confirm', true)
  }

  async showUnsubscribe(ctx: HttpContext) {
    const lead = await this.links.resolveUnsubscribeToken(String(ctx.params.token))
    if (!lead) return this.#notFound(ctx)
    return this.#render(ctx, 'unsubscribe', false)
  }

  async unsubscribe(ctx: HttpContext) {
    const lead = await this.links.resolveUnsubscribeToken(String(ctx.params.token))
    if (!lead) return this.#notFound(ctx)
    await this.followUps.withdraw(lead.id)
    return this.#render(ctx, 'unsubscribe', true)
  }

  #render({ inertia, request }: HttpContext, intent: 'confirm' | 'unsubscribe', done: boolean) {
    return inertia.render('marketing/simulator_follow_up', { intent, action: request.url(), done })
  }

  /** Lien altéré, retiré ou purgé : la page d'erreur, pas une réponse vide. */
  #notFound({ inertia, response }: HttpContext) {
    response.status(404)
    return inertia.render('errors/not_found', {})
  }
}
