import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { simulatorValidator } from '#validators/simulator'
import BoatHullService from '#services/boat_hull_service'
import QuotaService from '#services/quota_service'
import OrganizationService from '#services/organization_service'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'

@inject()
export default class SimulatorController {
  constructor(
    private boatHullService: BoatHullService,
    private quotaService: QuotaService,
    private organizationService: OrganizationService,
    private links: SimulatorLeadLinkService
  ) {}

  async saveSession({ request, response, session }: HttpContext) {
    const payload = await request.validateUsing(simulatorValidator)
    session.put('simulatorBoat', payload)
    return response.redirect('/signup?from=simulator')
  }

  /**
   * Lien d'inscription d'un e-mail (#1314) : remet le bateau simulé en session,
   * comme le bouton du site. Un jeton illisible mène à l'inscription simple.
   */
  async signupFromEmail({ params, response, session, auth }: HttpContext) {
    if (auth.user) return response.redirect().toRoute('dashboard')
    const boat = this.links.resolveSignupToken(String(params.token))
    if (!boat) return response.redirect('/signup')
    session.put('simulatorBoat', boat)
    return response.redirect('/signup?from=simulator')
  }

  async createBoat({ request, response, auth }: HttpContext) {
    const user = auth.getUserOrFail()
    if (!user.organizationId) {
      return response.redirect().toRoute('dashboard')
    }
    const org = await this.organizationService.findOrFail(user.organizationId)
    await this.quotaService.assertCanAddBoat(org)
    const payload = await request.validateUsing(simulatorValidator)
    const boat = await this.boatHullService.createFromSimulator(user.organizationId, payload)
    return response.redirect(`/boats/${boat.id}`)
  }
}
