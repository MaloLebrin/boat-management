import PortService from '#services/port_service'
import BoatListService from '#services/boat_list_service'
import ClientService from '#services/client_service'
import HarbourOfficeService from '#services/harbour_office_service'
import { PortHasBoatsError, PortNotFoundError } from '#exceptions/port_errors'
import PortPolicy from '#policies/port_policy'
import { createPortValidator, updatePortValidator } from '#validators/port'
import { countryOptions } from '#shared/helpers/countries'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class PortsController {
  constructor(
    private portService: PortService,
    private boatListService: BoatListService,
    private harbourOfficeService: HarbourOfficeService,
    private clientService: ClientService
  ) {}

  async index({ inertia, auth, bouncer }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(PortPolicy).authorize('viewAny')

    const ports = await this.portService.listForUser(user)

    return inertia.render('ports/index', { ports })
  }

  async create({ inertia, auth, bouncer, i18n }: HttpContext) {
    await auth.authenticate()
    await bouncer.with(PortPolicy).authorize('create')
    return inertia.render('ports/new', { countryOptions: countryOptions(i18n.locale) })
  }

  async store({ request, response, auth, bouncer }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(PortPolicy).authorize('create')

    const payload = await request.validateUsing(createPortValidator)
    const port = await this.portService.createForUser(user, payload)

    return response.redirect(`/ports/${port.id}`)
  }

  async show({ inertia, params, auth, response, bouncer }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    try {
      // L'autorisation passe **avant** le chargement des relations (#723) : la
      // page sert les pontons, les mouillages, les places, les taux
      // d'occupation — et la liste nominative des bateaux de l'organisation.
      // Un rôle sans `ports.view` n'a rien à y voir. Même ordre que `edit()`.
      const port = await this.portService.getForUserOrFail(user, Number(params.id))
      await bouncer.with(PortPolicy).authorize('view', port)

      const [portWithRelations, boats, harbour, clients] = await Promise.all([
        this.portService.getWithPontoonsAndMouillagesOrFail(user, Number(params.id)),
        this.boatListService.listNamesForOrg(user),
        // Capitainerie (#891) : escales, contrats, occupation.
        this.harbourOfficeService.forPort(port),
        this.clientService.listOptions(port.organizationId),
      ])
      return inertia.render('ports/show', { port: portWithRelations, boats, harbour, clients })
    } catch (error) {
      if (error instanceof PortNotFoundError) return response.redirect('/ports')
      throw error
    }
  }

  async edit({ inertia, params, auth, response, bouncer, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    try {
      const port = await this.portService.getForUserOrFail(user, Number(params.id))
      await bouncer.with(PortPolicy).authorize('edit', port)
      const portWithRelations = await this.portService.getWithPontoonsAndMouillagesOrFail(
        user,
        Number(params.id)
      )
      return inertia.render('ports/edit', {
        port: portWithRelations,
        countryOptions: countryOptions(i18n.locale),
      })
    } catch (error) {
      if (error instanceof PortNotFoundError) return response.redirect('/ports')
      throw error
    }
  }

  async update({ request, params, auth, response, bouncer }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    try {
      const port = await this.portService.getForUserOrFail(user, Number(params.id))
      await bouncer.with(PortPolicy).authorize('edit', port)
      const payload = await request.validateUsing(updatePortValidator)
      await this.portService.updateForUser(user, port, payload)
      return response.redirect(`/ports/${port.id}`)
    } catch (error) {
      if (error instanceof PortNotFoundError) return response.redirect('/ports')
      throw error
    }
  }

  async destroy({ params, auth, response, session, bouncer, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    try {
      const port = await this.portService.getForUserOrFail(user, Number(params.id))
      await bouncer.with(PortPolicy).authorize('delete', port)
      await this.portService.deleteForUser(user, port)
      return response.redirect('/ports')
    } catch (error) {
      if (error instanceof PortHasBoatsError) {
        session.flash('error', i18n.t('flash.ports.hasBoats'))
        return response.redirect(`/ports/${params.id}`)
      }
      if (error instanceof PortNotFoundError) return response.redirect('/ports')
      throw error
    }
  }
}
