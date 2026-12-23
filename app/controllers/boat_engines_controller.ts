import InventoryPolicy from '#policies/inventory_policy'
import InventoryService from '#services/inventory_service'
import ObjectTagService from '#services/object_tag_service'
import QuotaService from '#services/quota_service'
import BoatPolicy from '#policies/boat_policy'
import IncidentPolicy from '#policies/incident_policy'
import { toMediaRow } from '#transformers/media_row_transformer'
import { toMaintenanceTaskRows } from '#transformers/boat_transformer'
import { toTaskEquipmentSource } from '#transformers/maintenance_transformer'
import { maintenanceTaskPermissions } from '#utils/maintenance_task_permissions'
import AiAnalysisService from '#services/ai_analysis_service'
import BoatEquipmentService from '#services/boat_equipment_service'
import {
  BoatEngineInstrumentKeyTakenError,
  BoatEquipmentNotFoundError,
} from '#exceptions/boat_errors'
import BoatEngineDiagnosticService from '#services/boat_engine_diagnostic_service'
import BoatEnginePartService from '#services/boat_engine_part_service'
import BoatMaintenanceService from '#services/boat_maintenance_service'
import BoatMaintenanceTaskService from '#services/boat_maintenance_task_service'
import EngineCatalogService from '#services/engine_catalog_service'
import MediaService from '#services/media_service'
import OrganizationService from '#services/organization_service'
import {
  type BoatEngineFormBody,
  equipmentBodyToEnginePayload,
  incrementEngineHoursValidator,
  updateEngineInstrumentKeyValidator,
  storeBoatEngineValidator,
  updateBoatEngineValidator,
  updateEquipmentNotesValidator,
  updateEquipmentStatusValidator,
} from '#validators/boat_equipment'
import { INCREMENT_ENGINE_HOURS_ACTION } from '#shared/constants/offline_queue'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { AiSuggestion } from '#shared/types/ai'
import { deferJson } from '#utils/inertia_defer'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BoatContextService from '#services/boat_context_service'
import { initialTabParam } from '#utils/inertia_tab'

/**
 * Moteurs d'un bateau : fiche, formulaires et actions rapides (statut, notes,
 * heures, clé d'instrument). Extrait de l'ancien `BoatEquipmentController`
 * (#1066) — mêmes routes, mêmes noms de route (`boat_equipment.*`, figés par
 * `.as()` dans `start/routes/boats.ts`).
 */
@inject()
export default class BoatEnginesController {
  constructor(
    private boatContext: BoatContextService,
    private equipmentService: BoatEquipmentService,
    private maintenanceService: BoatMaintenanceService,
    private taskService: BoatMaintenanceTaskService,
    private mediaService: MediaService,
    private enginePartService: BoatEnginePartService,
    private organizationService: OrganizationService,
    private diagnosticService: BoatEngineDiagnosticService,
    private engineCatalogService: EngineCatalogService,
    private aiAnalysisService: AiAnalysisService,
    private inventoryService: InventoryService,
    private quotaService: QuotaService,
    private objectTagService: ObjectTagService
  ) {}

  async storeEngine({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const body = (await request.validateUsing(storeBoatEngineValidator)) as BoatEngineFormBody
    const tags = await this.objectTagService.accept(boat.organizationId, body.tags)
    try {
      await this.equipmentService.createEngine(loaded.user, boat, {
        ...equipmentBodyToEnginePayload(body),
        tags,
      })
    } catch (error) {
      if (error instanceof BoatEngineInstrumentKeyTakenError) {
        session.flash('error', i18n.t('flash.engine.instrumentKeyTaken'))
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.engine.added'))
    response.redirect(`/boats/${boat.id}`)
  }

  async editEngine({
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
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const engine = boat.engines.find((e) => e.id === Number(params.engineId))
    if (!engine) {
      session.flash('error', i18n.t('flash.engine.notFound'))
      response.redirect(`/boats/${boat.id}`)
      return
    }

    const [catalog, tags, tagOptions] = await Promise.all([
      this.engineCatalogService.formProps(request.qs().engineBrandId, engine.brand),
      this.objectTagService.tagsFor(boat.organizationId, 'boatEngine', [engine.id]),
      this.objectTagService.options(boat.organizationId),
    ])

    return inertia.render('boats/engine_edit', {
      boat: { id: boat.id, name: boat.name },
      engine: {
        id: engine.id,
        kind: engine.kind,
        fuel: engine.fuel,
        strokeType: engine.strokeType,
        family: engine.family,
        brand: engine.brand,
        model: engine.model,
        engineModelId: engine.engineModelId,
        serialNumber: engine.serialNumber,
        manufacturedAt: engine.manufacturedAt ? engine.manufacturedAt.toISODate() : null,
        powerHp: engine.powerHp,
        hours: engine.hours,
        installHours: engine.installHours,
        instrumentKey: engine.instrumentKey,
        status: engine.status,
        tags: tags.get(engine.id) ?? [],
      },
      tagOptions,
      ...catalog,
    })
  }

  async updateEngine({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const body = (await request.validateUsing(updateBoatEngineValidator)) as BoatEngineFormBody
    const tags = await this.objectTagService.accept(boat.organizationId, body.tags)
    const engineId = Number(params.engineId)

    try {
      await this.equipmentService.updateEngine(loaded.user, boat, engineId, {
        ...equipmentBodyToEnginePayload(body),
        tags,
      })
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
        response.redirect(`/boats/${boat.id}`)
        return
      }
      if (error instanceof BoatEngineInstrumentKeyTakenError) {
        session.flash('error', i18n.t('flash.engine.instrumentKeyTaken'))
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.engine.updated'))
    response.redirect(`/boats/${boat.id}/engines/${engineId}`)
  }

  async destroyEngine({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const org = await this.organizationService.findOrFail(boat.organizationId)

    try {
      await this.equipmentService.deleteEngine(loaded.user, boat, Number(params.engineId), org)
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
        response.redirect(`/boats/${boat.id}`)
        return
      }
      throw error
    }

    session.flash('success', i18n.t('flash.engine.removed'))
    response.redirect(`/boats/${boat.id}`)
  }

  async showEngine({ inertia, request, response, auth, params, bouncer, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.boatContext.resolveBoat({ auth, response, params })
    if (!loaded) return

    const { boat } = loaded
    // Même garde que `/boats/:id` : `resolveBoat` ne scope que par organisation,
    // et mechanic/boat_owner n'ont pas `boats.view`.
    await bouncer.with(BoatPolicy).authorize('view', boat)
    const engineId = Number(params.engineId)
    const engine = boat.engines.find((e) => e.id === engineId)

    if (!engine) {
      return response.redirect(`/boats/${boat.id}`)
    }

    const [canManage, canReportIncident, canViewInventory, org] = await Promise.all([
      bouncer.with(BoatPolicy).allows('edit', boat),
      bouncer.with(IncidentPolicy).allows('create', boat),
      bouncer.with(InventoryPolicy).allows('view'),
      this.organizationService.findOrFail(boat.organizationId),
    ])
    // Liaison au stock central (#892) : proposée seulement si le plan ouvre
    // l'inventaire et que le rôle peut le consulter.
    const inventoryOptions =
      canViewInventory && this.quotaService.canManageInventory(org)
        ? await this.inventoryService.options(boat.organizationId)
        : null

    const [
      maintenanceEvents,
      maintenanceTasks,
      engineMedia,
      engineParts,
      diagnosticCheckedStepKeys,
      taskPermissions,
    ] = await Promise.all([
      this.maintenanceService.listEventsForEngine(boat.id, engineId),
      this.taskService.listForEngine(boat.id, engineId),
      this.mediaService.listForEntity('boat_engine', engineId),
      this.enginePartService.listForEngine(engineId),
      this.diagnosticService.getCheckedStepKeysIfEligible(engine),
      maintenanceTaskPermissions(bouncer, boat),
    ])

    const [engineTags, partTags, tagOptions] = await Promise.all([
      this.objectTagService.tagsFor(boat.organizationId, 'boatEngine', [engineId]),
      this.objectTagService.tagsFor(
        boat.organizationId,
        'boatEnginePart',
        engineParts.map((part) => part.id)
      ),
      canManage ? this.objectTagService.options(boat.organizationId) : [],
    ])

    return inertia.render('boats/engine_show', {
      boat: { id: boat.id, name: boat.name },
      initialTab: initialTabParam(request),
      engine: {
        id: engine.id,
        kind: engine.kind,
        fuel: engine.fuel,
        strokeType: engine.strokeType,
        family: engine.family,
        brand: engine.brand,
        model: engine.model,
        serialNumber: engine.serialNumber,
        manufacturedAt: engine.manufacturedAt ? engine.manufacturedAt.toISODate() : null,
        powerHp: engine.powerHp,
        hours: engine.hours,
        installHours: engine.installHours,
        instrumentKey: engine.instrumentKey,
        status: engine.status,
        notes: engine.notes,
        documents: engineMedia.filter((m) => m.kind === 'document').map(toMediaRow),
        photos: engineMedia.filter((m) => m.kind === 'photo').map(toMediaRow),
        parts: engineParts.map((p) => ({
          id: p.id,
          designation: p.designation,
          reference: p.reference,
          stock: p.stock,
          minStockAlert: p.minStockAlert,
          supplier: p.supplier,
          notes: p.notes,
          wearState: p.wearState,
          documents: [],
          photos: [],
          purchasePrice: p.purchasePrice ? Number.parseFloat(p.purchasePrice) : null,
          purchasedAt: p.purchasedAt ? p.purchasedAt.toISODate() : null,
          inventoryItem: p.inventoryItem
            ? {
                id: p.inventoryItem.id,
                name: p.inventoryItem.name,
                quantity: p.inventoryItem.quantity,
                minQuantity: p.inventoryItem.minQuantity,
                unit: p.inventoryItem.unit,
              }
            : null,
          tags: partTags.get(p.id) ?? [],
        })),
        tags: engineTags.get(engine.id) ?? [],
      },
      tagOptions,
      inventoryOptions,
      maintenanceEvents: maintenanceEvents.map((ev) => ({
        id: ev.id,
        subject: ev.subject,
        title: ev.title,
        notes: ev.notes,
        performedAt: ev.performedAt.toISODate()!,
        engineCaption: ev.engineCaption,
        parts: ev.parts.map((p) => ({
          id: p.id,
          name: p.name,
          quantity: p.quantity,
          notes: p.notes,
        })),
      })),
      maintenanceTasks: toMaintenanceTaskRows(maintenanceTasks),
      taskEquipment: toTaskEquipmentSource({ engines: [engine] }),
      taskPermissions,
      diagnosticCheckedStepKeys,
      canManage,
      canReportIncident,
      // Jamais `null` ici : le serializer d'Inertia jette « Cannot serialize
      // an item with null value » quand un callback différé résout `null`
      // (#478) — l'absence d'analyse est donc portée par la liste vide.
      aiSuggestions: inertia.defer(
        deferJson(async () => {
          const latest = await this.aiAnalysisService.getLatestEngineSuggestions(
            loaded.user.id,
            engineId,
            boat.organizationId,
            toAppLocale(i18n.locale)
          )
          if (!latest) return []
          try {
            return JSON.parse(latest.responseText) as AiSuggestion[]
          } catch {
            return []
          }
        })
      ),
    })
  }

  async updateEngineStatus({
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
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const { status } = await request.validateUsing(updateEquipmentStatusValidator)

    try {
      await this.equipmentService.updateEngineStatus(
        loaded.user,
        boat,
        Number(params.engineId),
        status
      )
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
        response.redirect(`/boats/${boat.id}`)
        return
      }
      throw error
    }

    response.redirect().back()
  }

  async updateEngineNotes({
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
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const { notes } = await request.validateUsing(updateEquipmentNotesValidator)

    try {
      await this.equipmentService.updateEngineNotes(
        loaded.user,
        boat,
        Number(params.engineId),
        notes ?? null
      )
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
        response.redirect(`/boats/${boat.id}`)
        return
      }
      throw error
    }

    response.redirect().back()
  }

  async updateEngineInstrumentKey({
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
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const { instrumentKey } = await request.validateUsing(updateEngineInstrumentKeyValidator)

    try {
      await this.equipmentService.setEngineInstrumentKey(
        loaded.user,
        boat,
        Number(params.engineId),
        instrumentKey ?? null
      )
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
        response.redirect(`/boats/${boat.id}`)
        return
      }
      if (error instanceof BoatEngineInstrumentKeyTakenError) {
        session.flash('error', i18n.t('flash.engine.instrumentKeyTaken'))
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.engine.instrumentKeySaved'))
    response.redirect().back()
  }

  async incrementEngineHours({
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
    await bouncer.with(BoatPolicy).authorize('edit', boat)

    const { hoursIncrement } = await request.validateUsing(incrementEngineHoursValidator)

    try {
      await this.equipmentService.incrementEngineHours(
        loaded.user,
        boat,
        Number(params.engineId),
        hoursIncrement
      )
    } catch (error) {
      if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
        // Un incrément enfilé hors-ligne dont le moteur a disparu entre-temps :
        // le marqueur le range dans « échecs » au lieu de le laisser disparaître
        // avec les heures saisies (#727). Pas de `createdResourceId` ici —
        // l'action n'ouvre aucune ressource dont d'autres dépendraient.
        session.flash('rejectedType', INCREMENT_ENGINE_HOURS_ACTION)
        response.redirect(`/boats/${boat.id}`)
        return
      }
      throw error
    }

    response.redirect().back()
  }
}
