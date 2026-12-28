import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'
import SimulatorLeadService from '#services/simulator_lead_service'

/**
 * Désinscription des relances du simulateur (#1314) : jeton signé, sans session.
 * Le GET n'est qu'une page de confirmation, les antivirus de messagerie suivent
 * les liens. Le POST vient de cette page ou du bouton « Se désabonner » d'une
 * messagerie, qui n'attend qu'une réponse 200.
 */
@inject()
export default class SimulatorUnsubscribeController {
  constructor(
    private links: SimulatorLeadLinkService,
    private leads: SimulatorLeadService
  ) {}

  async show({ inertia, request, response, params }: HttpContext) {
    const lead = await this.links.resolveUnsubscribeToken(String(params.token))
    if (!lead) return response.notFound()
    return inertia.render('marketing/simulator_unsubscribe', { action: request.url(), done: false })
  }

  async store({ inertia, request, response, params }: HttpContext) {
    const lead = await this.links.resolveUnsubscribeToken(String(params.token))
    if (!lead) return response.notFound()
    await this.leads.withdrawFollowUpConsent(lead)
    return inertia.render('marketing/simulator_unsubscribe', { action: request.url(), done: true })
  }
}
