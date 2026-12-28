import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BoatPolicy from '#policies/boat_policy'
import { SIMULATOR_ADD_BOAT_PATH } from '#shared/constants/auth'
import { computeSimulatorCosts } from '#shared/simulator_costs'
import type { SimulatorBoatInput } from '#shared/types/simulator'
import { simulatorValidator } from '#validators/simulator'
import BoatHullService from '#services/boat_hull_service'
import QuotaService from '#services/quota_service'
import OrganizationService from '#services/organization_service'
import SimulatorFollowUpService from '#services/simulator_follow_up_service'
import SimulatorLeadLinkService from '#services/simulator_lead_link_service'

@inject()
export default class SimulatorController {
  constructor(
    private boatHullService: BoatHullService,
    private quotaService: QuotaService,
    private organizationService: OrganizationService,
    private links: SimulatorLeadLinkService,
    private followUps: SimulatorFollowUpService
  ) {}

  async saveSession({ request, response, session }: HttpContext) {
    const payload = await request.validateUsing(simulatorValidator)
    session.put('simulatorBoat', payload)
    return response.redirect('/signup?from=simulator')
  }

  /**
   * Bouton d'un e-mail (#1314) : remet le bateau simulé en session, puis mène à
   * l'ajout à la flotte si l'adresse a un compte, sinon à l'inscription. Un jeton
   * illisible perd le bateau, pas le visiteur.
   */
  async signupFromEmail({ params, response, session, auth }: HttpContext) {
    const resolved = await this.links.resolveSignupToken(String(params.token))
    if (!resolved) return response.redirect(auth.user ? '/dashboard' : '/signup')

    session.put('simulatorBoat', resolved.boat)
    if (auth.user) return response.redirect(SIMULATOR_ADD_BOAT_PATH)
    // La connexion reprend ensuite vers l'ajout (`SessionLoginService.complete`).
    if (resolved.lead && (await this.followUps.hasAccount(resolved.lead))) {
      return response.redirect('/login')
    }
    return response.redirect('/signup?from=simulator')
  }

  /** Propose d'ajouter le bateau gardé en session ; rien n'est créé sans un clic. */
  async addBoat({ inertia, response, session, auth, bouncer }: HttpContext) {
    const user = auth.getUserOrFail()
    const input = session.get('simulatorBoat') as SimulatorBoatInput | undefined
    if (!input || !user.organizationId || (await bouncer.with(BoatPolicy).denies('create'))) {
      session.forget('simulatorBoat')
      return response.redirect().toRoute('dashboard')
    }
    const org = await this.organizationService.findOrFail(user.organizationId)
    return inertia.render('marketing/simulator_add_boat', {
      input,
      breakdown: computeSimulatorCosts(input),
      canAddBoat: await this.quotaService.canAddBoat(org),
    })
  }

  async createBoat({ request, response, session, auth, bouncer }: HttpContext) {
    const user = auth.getUserOrFail()
    if (!user.organizationId) {
      return response.redirect().toRoute('dashboard')
    }
    await bouncer.with(BoatPolicy).authorize('create')
    const org = await this.organizationService.findOrFail(user.organizationId)
    await this.quotaService.assertCanAddBoat(org)
    const payload = await request.validateUsing(simulatorValidator)
    const boat = await this.boatHullService.createFromSimulator(user.organizationId, payload)
    session.forget('simulatorBoat')
    return response.redirect(`/boats/${boat.id}`)
  }
}
