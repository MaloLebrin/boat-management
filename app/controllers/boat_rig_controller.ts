import BoatPolicy from '#policies/boat_policy'
import IncidentPolicy from '#policies/incident_policy'
import { toMediaRow } from '#transformers/media_row_transformer'
import { toMaintenanceTaskRows } from '#transformers/boat_transformer'
import { toTaskEquipmentSource } from '#transformers/maintenance_transformer'
import { maintenanceTaskPermissions } from '#utils/maintenance_task_permissions'
import BoatEquipmentService from '#services/boat_equipment_service'
import BoatMaintenanceTaskService from '#services/boat_maintenance_task_service'
import MediaService from '#services/media_service'
import ObjectTagService from '#services/object_tag_service'
import OrganizationService from '#services/organization_service'
import {
  type BoatRigFormBody,
  equipmentBodyToRigPayload,
  upsertBoatRigValidator,
} from '#validators/boat_equipment'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BoatContextService from '#services/boat_context_service'
import { initialTabParam } from '#utils/inertia_tab'

/**
 * Gréement d'un bateau (un seul par bateau) : fiche, formulaire, upsert et
 * suppression. Extrait de l'ancien `BoatEquipmentController` (#1066) — mêmes
 * routes, mêmes noms de route.
 */
@inject()
export default class BoatRigController {
  constructor(
    private boatContext: BoatContextService,
    private equipmentService: BoatEquipmentService,
    private taskService: BoatMaintenanceTaskService,
    private mediaService: MediaService,
    private organizationService: OrganizationService,
    private objectTagService: ObjectTagService
  ) {}

  async showRig({ inertia, request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    // Même garde que `/boats/:id` : `resolveBoat` ne scope que par organisation,
    // et mechanic/boat_owner n'ont pas `boats.view`.
    await bouncer.with(BoatPolicy).authorize('view', boat)
    const rig = boat.rig
    if (!rig) {
      session.flash('error', i18n.t('flash.rig.notFound'))
      response.redirect(`/boats/${boat.id}`)
      return
    }

    const [canManage, canReportIncident, media, maintenanceTasks, taskPermissions, tags] =
      await Promise.all([
        bouncer.with(BoatPolicy).allows('edit', boat),
        bouncer.with(IncidentPolicy).allows('create', boat),
        this.mediaService.listForEntity('boat_rig', rig.id),
        this.taskService.listForEquipment(boat.id, { type: 'rig', id: rig.id }),
        maintenanceTaskPermissions(bouncer, boat),
        this.objectTagService.tagsFor(boat.organizationId, 'boatRig', [rig.id]),
      ])

    return inertia.render('boats/rig_show', {
      boat: { id: boat.id, name: boat.name },
      initialTab: initialTabParam(request),
      rig: {
        id: rig.id,
        rigType: rig.rigType,
        manufacturedAt: rig.manufacturedAt ? rig.manufacturedAt.toISODate() : null,
        mastCount: rig.mastCount,
        spreaders: rig.spreaders,
        status: rig.status,
        notes: rig.notes,
        photos: media.filter((m) => m.kind === 'photo').map(toMediaRow),
        tags: tags.get(rig.id) ?? [],
      },
      canManage,
      canReportIncident,
      maintenanceTasks: toMaintenanceTaskRows(maintenanceTasks),
      taskEquipment: toTaskEquipmentSource({ rig }),
      taskPermissions,
    })
  }

  async editRig({ inertia, response, auth, params, bouncer }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const rigIds = boat.rig ? [boat.rig.id] : []
    const [tags, tagOptions] = await Promise.all([
      this.objectTagService.tagsFor(boat.organizationId, 'boatRig', rigIds),
      this.objectTagService.options(boat.organizationId),
    ])

    return inertia.render('boats/rig_edit', {
      boat: { id: boat.id, name: boat.name },
      rig: boat.rig
        ? {
            id: boat.rig.id,
            rigType: boat.rig.rigType,
            manufacturedAt: boat.rig.manufacturedAt ? boat.rig.manufacturedAt.toISODate() : null,
            mastCount: boat.rig.mastCount,
            spreaders: boat.rig.spreaders,
            status: boat.rig.status,
            notes: boat.rig.notes,
            tags: tags.get(boat.rig.id) ?? [],
          }
        : null,
      tagOptions,
    })
  }

  async upsertRig({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const body = (await request.validateUsing(upsertBoatRigValidator)) as BoatRigFormBody
    const tags = await this.objectTagService.accept(boat.organizationId, body.tags)
    await this.equipmentService.upsertRig(loaded.user, boat, {
      ...equipmentBodyToRigPayload(body),
      tags,
    })

    session.flash('success', i18n.t('flash.rig.saved'))
    response.redirect(`/boats/${boat.id}`)
  }

  async destroyRig({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const org = await this.organizationService.findOrFail(boat.organizationId)
    await this.equipmentService.deleteRig(loaded.user, boat, org)

    session.flash('success', i18n.t('flash.rig.removed'))
    response.redirect(`/boats/${boat.id}`)
  }
}
