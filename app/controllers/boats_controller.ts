import OrganizationService from '#services/organization_service'
import { SpotNotFoundError } from '#exceptions/port_errors'
import { boatOwnerPortalRedirect } from '#utils/staff_route_guard'
import AuditLogService from '#services/audit_log_service'
import BoatCatalogService from '#services/boat_catalog_service'
import BoatListService from '#services/boat_list_service'
import BoatOwnerService from '#services/boat_owner_service'
import BoatShowPageService from '#services/boat_show_page_service'
import { toEditForm } from '#transformers/boat_transformer'
import { toPortFormOptions } from '#transformers/port_transformer'
import { applyInstrumentCsp } from '#utils/csp_connect_src'
import BoatContextService from '#services/boat_context_service'
import BoatHullService from '#services/boat_hull_service'
import {
  RegistrationNumberTakenError,
  TrashedBoatNameHeldError,
  TrashedBoatRegistrationHeldError,
} from '#exceptions/boat_errors'
import PortService from '#services/port_service'
import QuotaService from '#services/quota_service'
import SpotService from '#services/spot_service'
import BoatPolicy from '#policies/boat_policy'
import { createBoatValidator, updateBoatValidator } from '#validators/boat'
import { assignBoatValidator } from '#validators/marina_layout'
import { countryOptions } from '#shared/helpers/countries'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class BoatsController {
  constructor(
    private boatContext: BoatContextService,
    private boatService: BoatHullService,
    private boatShowPage: BoatShowPageService,
    private boatListService: BoatListService,
    private portService: PortService,
    private spotService: SpotService,
    private quotaService: QuotaService,
    private auditLogService: AuditLogService,
    private boatOwnerService: BoatOwnerService,
    private boatCatalogService: BoatCatalogService,
    private organizationService: OrganizationService
  ) {}

  async index({ inertia, auth, request, bouncer, response }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await this.organizationService.loadForUser(user)

    const portalRedirect = await boatOwnerPortalRedirect(user)
    if (portalRedirect) return response.redirect(portalRedirect)

    await bouncer.with(BoatPolicy).authorize('view')

    const rawQuery = { ...request.qs() }
    const canManageTrash = await bouncer.with(BoatPolicy).allows('manageTrash')
    if (!canManageTrash) rawQuery.trashed = undefined

    const [{ boats, filters }, boatQuota] = await Promise.all([
      this.boatListService.listForUser(user, rawQuery),
      user.organization
        ? this.quotaService.getBoatUsage(user.organization)
        : Promise.resolve({ used: 0, limit: 0 }),
    ])

    const canAddBoat = boatQuota.limit === null || boatQuota.used < boatQuota.limit

    return inertia.render('boats/index', {
      boats,
      filters,
      canAddBoat,
      boatQuota,
    })
  }

  async create({ inertia, auth, bouncer, response, session, i18n, request }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(BoatPolicy).authorize('create')
    await this.organizationService.loadForUser(user)

    if (!user.organization || !(await this.quotaService.canAddBoat(user.organization))) {
      session.flash('error', i18n.t('flash.quota.boatsExceeded'))
      session.flash('errorAction', '/settings/billing')
      return response.redirect('/boats')
    }

    const [ports, portOptions, brands, catalog] = await Promise.all([
      this.portService.listWithSpotsForOrg(user),
      this.portService.listNamesForOrg(user),
      this.boatCatalogService.listBrands(),
      this.resolveCatalogModels(request.qs().brandId),
    ])

    return inertia.render('boats/new', {
      ports: toPortFormOptions(ports),
      portOptions,
      brands,
      catalogModels: catalog.models,
      catalogBrandId: catalog.brandId,
      // Paresseuse : inutile au rechargement partiel de `catalogModels`.
      countryOptions: () => countryOptions(i18n.locale),
    })
  }

  /**
   * Modèles de la marque sélectionnée, rechargés par le formulaire via
   * `router.reload({ only: ['catalogModels'], data: { brandId } })` (#571) —
   * aucune route `/api` ni `fetch` n'est nécessaire côté Inertia.
   *
   * À l'édition, aucun `brandId` n'est encore dans l'URL : on rapproche alors
   * le `manufacturer` déjà saisi d'une marque du catalogue, pour que la liste
   * des modèles soit utile dès l'ouverture du formulaire.
   */
  private async resolveCatalogModels(rawBrandId: unknown, manufacturer?: string | null) {
    const requestedId = Number(rawBrandId)
    if (Number.isInteger(requestedId) && requestedId > 0) {
      return {
        brandId: requestedId,
        models: await this.boatCatalogService.listModels({ brandId: requestedId }),
      }
    }

    const brand = await this.boatCatalogService.resolveBrand(manufacturer)
    if (!brand) return { brandId: null, models: [] }

    return {
      brandId: brand.id,
      models: await this.boatCatalogService.listModels({ brandId: brand.id }),
    }
  }

  async store({ request, response, auth, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(BoatPolicy).authorize('create')

    await this.organizationService.loadForUser(user)
    await this.quotaService.assertCanAddBoat(user.organization)

    const payload = await request.validateUsing(createBoatValidator)

    try {
      const boat = await this.boatService.createForUser(user, payload)

      await this.auditLogService.log({
        organizationId: user.organizationId!,
        userId: user.id,
        action: 'boat.create',
        entityType: 'boat',
        entityId: boat.id,
        metadata: { name: boat.name },
      })

      response.redirect(`/boats/${boat.id}`)
    } catch (error) {
      if (error instanceof SpotNotFoundError) {
        session.flash('error', i18n.t('flash.spot.notInOrg'))
        return response.redirect().back()
      }
      if (error instanceof RegistrationNumberTakenError) {
        session.flash('error', i18n.t('flash.boat.registrationTaken'))
        return response.redirect().back()
      }
      if (error instanceof TrashedBoatNameHeldError) {
        session.flash('error', i18n.t('flash.boat.nameHeldByTrash'))
        return response.redirect().back()
      }
      if (error instanceof TrashedBoatRegistrationHeldError) {
        session.flash('error', i18n.t('flash.boat.registrationHeldByTrash'))
        return response.redirect().back()
      }
      throw error
    }
  }

  /**
   * Autorise et rend : les props de la fiche sont construites par
   * `BoatShowPageService` (#1063).
   */
  async show({
    inertia,
    params,
    request,
    auth,
    response,
    bouncer,
    i18n,
    impersonation,
  }: HttpContext) {
    await auth.authenticate()
    const resolved = await this.boatContext.resolveBoatDetail({ auth, response, params }, 'id')
    if (!resolved) return
    const { user, boat } = resolved

    await bouncer.with(BoatPolicy).authorize('view', boat)

    const page = await this.boatShowPage.build(user, boat, {
      bouncer,
      inertia,
      request,
      i18n,
      impersonation,
    })

    // La CSP doit déjà ouvrir `connect-src` vers le serveur Signal K du bateau
    // quand la page arrive (#988, D2).
    if (page.instrumentSource?.enabled) applyInstrumentCsp({ response }, page.instrumentSource)

    return inertia.render('boats/show', page.props)
  }

  async edit({ inertia, params, auth, response, bouncer, request, i18n }: HttpContext) {
    await auth.authenticate()
    const resolved = await this.boatContext.resolveBoat({ auth, response, params }, 'id')
    if (!resolved) return
    const { user, boat } = resolved

    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const [ports, portOptions, owners, ownerCandidates, brands, catalog] = await Promise.all([
      this.portService.listWithSpotsForOrg(user),
      this.portService.listNamesForOrg(user),
      this.boatOwnerService.listOwners(boat),
      this.boatOwnerService.listEligibleOwnerCandidates(boat),
      this.boatCatalogService.listBrands(),
      this.resolveCatalogModels(request.qs().brandId, boat.manufacturer),
    ])

    return inertia.render('boats/edit', {
      boat: toEditForm(boat),
      ports: toPortFormOptions(ports),
      portOptions,
      brands,
      catalogModels: catalog.models,
      catalogBrandId: catalog.brandId,
      // Paresseuse : inutile au rechargement partiel de `catalogModels`.
      countryOptions: () => countryOptions(i18n.locale),
      owners: owners.map((owner) => ({
        id: owner.id,
        fullName: owner.fullName,
        email: owner.email,
      })),
      ownerCandidates: ownerCandidates.map((candidate) => ({
        id: candidate.id,
        fullName: candidate.fullName,
        email: candidate.email,
      })),
    })
  }

  async update({ request, params, auth, response, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const resolved = await this.boatContext.resolveBoat({ auth, response, params }, 'id')
    if (!resolved) return
    const { user, boat } = resolved

    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const payload = await request.validateUsing(updateBoatValidator)

    try {
      await this.boatService.updateForUser(user, boat, payload)

      await this.auditLogService.log({
        organizationId: user.organizationId!,
        userId: user.id,
        action: 'boat.update',
        entityType: 'boat',
        entityId: boat.id,
        metadata: { name: boat.name },
      })

      response.redirect(`/boats/${boat.id}`)
    } catch (error) {
      if (error instanceof SpotNotFoundError) {
        session.flash('error', i18n.t('flash.spot.notInOrg'))
        return response.redirect().back()
      }
      if (error instanceof RegistrationNumberTakenError) {
        session.flash('error', i18n.t('flash.boat.registrationTaken'))
        return response.redirect().back()
      }
      if (error instanceof TrashedBoatNameHeldError) {
        session.flash('error', i18n.t('flash.boat.nameHeldByTrash'))
        return response.redirect().back()
      }
      if (error instanceof TrashedBoatRegistrationHeldError) {
        session.flash('error', i18n.t('flash.boat.registrationHeldByTrash'))
        return response.redirect().back()
      }
      throw error
    }
  }

  async assign({ request, params, auth, response, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const resolved = await this.boatContext.resolveBoat({ auth, response, params }, 'id')
    if (!resolved) return
    const { boat } = resolved

    await bouncer.with(BoatPolicy).authorize('edit', boat)
    const payload = await request.validateUsing(assignBoatValidator)

    try {
      if (payload.spotId !== null) {
        await this.spotService.getForUserOrFail(user, payload.spotId)
      }

      await this.boatService.updateAssignment(boat, { spotId: payload.spotId })
      return response.redirect().back()
    } catch (error) {
      if (error instanceof SpotNotFoundError) {
        session.flash('error', i18n.t('flash.spot.notInOrg'))
        return response.redirect().back()
      }
      throw error
    }
  }
}
