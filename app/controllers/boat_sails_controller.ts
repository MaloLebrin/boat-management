import BoatPolicy from '#policies/boat_policy'
import IncidentPolicy from '#policies/incident_policy'
import { toMediaRow } from '#transformers/media_row_transformer'
import { toMaintenanceTaskRows } from '#transformers/boat_transformer'
import { toTaskEquipmentSource } from '#transformers/maintenance_transformer'
import { maintenanceTaskPermissions } from '#utils/maintenance_task_permissions'
import BoatEquipmentService from '#services/boat_equipment_service'
import { BoatEquipmentNotFoundError } from '#exceptions/boat_errors'
import BoatMaintenanceTaskService from '#services/boat_maintenance_task_service'
import MediaService from '#services/media_service'
import OrganizationService from '#services/organization_service'
import SailLoftService from '#services/sail_loft_service'
import {
  type BoatSailFormBody,
  equipmentBodyToSailPayload,
  storeBoatSailValidator,
  updateBoatSailValidator,
} from '#validators/boat_equipment'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BoatContextService from '#services/boat_context_service'
import { initialTabParam } from '#utils/inertia_tab'

/**
 * Voiles d'un bateau : fiche, formulaires et suppression. Extrait de l'ancien
 * `BoatEquipmentController` (#1066) — mêmes routes, mêmes noms de route.
 */
@inject()
export default class BoatSailsController {
  constructor(
    private boatContext: BoatContextService,
    private equipmentService: BoatEquipmentService,
    private taskService: BoatMaintenanceTaskService,
    private mediaService: MediaService,
    private organizationService: OrganizationService,
    private sailLoftService: SailLoftService
  ) {}

  async storeSail({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const body = (await request.validateUsing(storeBoatSailValidator)) as BoatSailFormBody
    await this.equipmentService.createSail(loaded.user, boat, equipmentBodyToSailPayload(body))

    session.flash('success', i18n.t('flash.sail.added'))
    response.redirect(`/boats/${boat.id}`)
  }

  async editSail({ inertia, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const sail = boat.sails.find((s) => s.id === Number(params.sailId))
    if (!sail) {
      session.flash('error', i18n.t('flash.sail.notFound'))
      response.redirect(`/boats/${boat.id}`)
      return
    }

    return inertia.render('boats/sail_edit', {
      boat: { id: boat.id, name: boat.name },
      sail: {
        id: sail.id,
        sailType: sail.sailType,
        manufacturedAt: sail.manufacturedAt ? sail.manufacturedAt.toISODate() : null,
        areaM2: sail.areaM2,
        material: sail.material,
        reefPoints: sail.reefPoints,
        status: sail.status,
        notes: sail.notes,
        sailmaker: sail.sailmaker,
        sailLoftId: sail.sailLoftId,
        purchasePrice: sail.purchasePrice ? Number.parseFloat(sail.purchasePrice) : null,
        purchasedAt: sail.purchasedAt ? sail.purchasedAt.toISODate() : null,
      },
      ...(await this.sailLoftService.formProps(sail)),
    })
  }

  async showSail({
    inertia,
    request,
    response,
    auth,
    params,
    bouncer,
    session,
    i18n,
  }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    // Même garde que `/boats/:id` : `resolveBoat` ne scope que par organisation,
    // et mechanic/boat_owner n'ont pas `boats.view`.
    await bouncer.with(BoatPolicy).authorize('view', boat)
    const sail = boat.sails.find((s) => s.id === Number(params.sailId))
    if (!sail) {
      session.flash('error', i18n.t('flash.sail.notFound'))
      response.redirect(`/boats/${boat.id}`)
      return
    }

    const [canManage, canReportIncident, media, maintenanceTasks, taskPermissions] =
      await Promise.all([
        bouncer.with(BoatPolicy).allows('edit', boat),
        bouncer.with(IncidentPolicy).allows('create', boat),
        this.mediaService.listForEntity('boat_sail', sail.id),
        this.taskService.listForEquipment(boat.id, { type: 'sail', id: sail.id }),
        maintenanceTaskPermissions(bouncer, boat),
      ])

    return inertia.render('boats/sail_show', {
      boat: { id: boat.id, name: boat.name },
      initialTab: initialTabParam(request),
      sail: {
        id: sail.id,
        sailType: sail.sailType,
        manufacturedAt: sail.manufacturedAt ? sail.manufacturedAt.toISODate() : null,
        areaM2: sail.areaM2,
        material: sail.material,
        reefPoints: sail.reefPoints,
        status: sail.status,
        notes: sail.notes,
        sailmaker: sail.sailmaker,
        sailLoftId: sail.sailLoftId,
        photos: media.filter((m) => m.kind === 'photo').map(toMediaRow),
      },
      canManage,
      canReportIncident,
      maintenanceTasks: toMaintenanceTaskRows(maintenanceTasks),
      taskEquipment: toTaskEquipmentSource({ sails: [sail] }),
      taskPermissions,
    })
  }

  async updateSail({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const body = (await request.validateUsing(updateBoatSailValidator)) as BoatSailFormBody

    try {
      await this.equipmentService.updateSail(
        loaded.user,
        boat,
        Number(params.sailId),
        equipmentBodyToSailPayload(body)
      )
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.sail.notFound'))
        response.redirect(`/boats/${boat.id}`)
        return
      }
      throw error
    }

    session.flash('success', i18n.t('flash.sail.updated'))
    response.redirect(`/boats/${boat.id}`)
  }

  async destroySail({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const org = await this.organizationService.findOrFail(boat.organizationId)

    try {
      await this.equipmentService.deleteSail(loaded.user, boat, Number(params.sailId), org)
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.sail.notFound'))
        response.redirect(`/boats/${boat.id}`)
        return
      }
      throw error
    }

    session.flash('success', i18n.t('flash.sail.removed'))
    response.redirect(`/boats/${boat.id}`)
  }
}
