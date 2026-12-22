import {
  BoatInspectionConflictError,
  BoatInspectionLockedError,
  BoatInspectionNotFoundError,
  BoatInspectionValidationError,
} from '#exceptions/inspection_errors'
import {
  BoatEquipmentActionNotFoundError,
  BoatEquipmentActionValidationError,
} from '#exceptions/equipment_action_errors'
import BoatInspectionService, { assertInspectionUnlocked } from '#services/boat_inspection_service'
import BoatPricingService from '#services/boat_pricing_service'
import BoatEquipmentActionService from '#services/boat_equipment_action_service'
import MediaService from '#services/media_service'
import OrganizationService from '#services/organization_service'
import InspectionPolicy from '#policies/inspection_policy'
import EquipmentActionPolicy from '#policies/equipment_action_policy'
import BoatPolicy from '#policies/boat_policy'
import {
  clearBoatInspectionItemValidator,
  createBoatInspectionValidator,
  setBoatInspectionItemValidator,
  updateBoatInspectionValidator,
} from '#validators/boat_inspection'
import { createBoatEquipmentActionValidator } from '#validators/boat_equipment_action'
import {
  toBoatInspectionItemRow,
  toBoatInspectionRow,
} from '#transformers/boat_inspection_transformer'
import { inspectionCategoryForBoat } from '#shared/helpers/inspection_checklist'
import {
  CREATE_INSPECTION_ACTION,
  CREATE_INSPECTION_DEFECT_ACTION,
  UPDATE_INSPECTION_ACTION,
} from '#shared/constants/offline_queue'
import { toBoatReservationRow } from '#transformers/boat_reservation_transformer'
import { toBoatEquipmentActionRow } from '#transformers/boat_equipment_action_transformer'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BoatContextService from '#services/boat_context_service'
import { toConflictData } from '#transformers/offline_conflict_transformer'

@inject()
export default class BoatInspectionsController {
  constructor(
    private boatContext: BoatContextService,
    private inspectionService: BoatInspectionService,
    private equipmentActionService: BoatEquipmentActionService,
    private mediaService: MediaService,
    private organizationService: OrganizationService,
    private boatPricingService: BoatPricingService
  ) {}

  async show({ inertia, params, auth, bouncer, response }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { boat, reservation } = loaded

    await bouncer.with(InspectionPolicy).authorize('view', reservation)

    let inspections
    try {
      inspections = await this.inspectionService.listForReservation(user, reservation)
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        response.redirect(`/boats/${boat.id}/reservations`)
        return
      }
      throw error
    }

    const [canEdit, canDelete, canManageActions, canDeleteActions, canManagePayment] =
      await Promise.all([
        bouncer.with(InspectionPolicy).allows('edit', reservation),
        bouncer.with(InspectionPolicy).allows('delete', reservation),
        bouncer.with(EquipmentActionPolicy).allows('create', boat),
        bouncer.with(EquipmentActionPolicy).allows('delete', boat),
        // Caution (#875) : même garde que les encaissements.
        bouncer.with(BoatPolicy).allows('manage', boat),
      ])

    const inspectionsWithMedia = await Promise.all(
      inspections.map(async (inspection) => {
        const actions = await this.equipmentActionService.listForInspection(user, boat, inspection)
        const items = await this.inspectionService.listItems(user, reservation, inspection.id)
        // Le PDF signé archivé (#889) est un média de l'inspection, pas une photo.
        const media = await this.mediaService.listForEntity('inspection', inspection.id)
        return {
          ...toBoatInspectionRow(inspection),
          photos: media.filter((entry) => entry.kind === 'photo'),
          actions: actions.map(toBoatEquipmentActionRow),
          items: items.map(toBoatInspectionItemRow),
        }
      })
    )

    const currencyOf = await this.boatPricingService.currencyByBoat(boat.organizationId, [boat.id])
    return inertia.render('boats/reservation_inspection', {
      // La catégorie (repli legacy inclus) filtre la checklist côté client (#584).
      boat: { id: boat.id, name: boat.name, category: inspectionCategoryForBoat(boat) },
      reservation: toBoatReservationRow(reservation, boat.name, currencyOf(boat.id)),
      inspections: inspectionsWithMedia,
      canEdit,
      canDelete,
      canManageActions,
      canDeleteActions,
      canManagePayment,
    })
  }

  async store({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { boat, reservation } = loaded
    await bouncer.with(InspectionPolicy).authorize('create', reservation)

    const payload = await request.validateUsing(createBoatInspectionValidator)

    let inspection
    try {
      inspection = await this.inspectionService.createForReservation(user, reservation, {
        kind: payload.kind,
        performedAt: payload.performedAt,
        tzOffsetMinutes: payload.tzOffsetMinutes,
        fuelLevel: payload.fuelLevel ?? null,
        engineHours: payload.engineHours ?? null,
        notes: payload.notes ?? null,
      })
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        session.flash('error', i18n.t('flash.inspections.notFound'))
        session.flash('rejectedType', CREATE_INSPECTION_ACTION)
        return response.redirect().back()
      }
      if (error instanceof BoatInspectionValidationError) {
        session.flash('error', i18n.t(`flash.inspections.${error.errorCode}`))
        session.flash('rejectedType', CREATE_INSPECTION_ACTION)
        return response.redirect().back()
      }
      throw error
    }

    // Résolution de dépendances (#622) : une inspection créée hors-ligne porte
    // un ID temporaire côté client. L'ID réel remonte ici pour que la file
    // réécrive les actions filles (défauts) avant de les rejouer.
    session.flash('createdResourceType', CREATE_INSPECTION_ACTION)
    session.flash('createdResourceId', String(inspection.id))
    session.flash('success', i18n.t('flash.inspections.created'))
    response.redirect(`/boats/${boat.id}/reservations/${reservation.id}/inspection`)
  }

  async update({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { boat, reservation } = loaded
    await bouncer.with(InspectionPolicy).authorize('edit', reservation)

    const payload = await request.validateUsing(updateBoatInspectionValidator)

    try {
      await this.inspectionService.updateForReservation(
        user,
        reservation,
        Number(params.inspectionId),
        {
          expectedUpdatedAt: payload._expectedUpdatedAt,
          performedAt: payload.performedAt,
          tzOffsetMinutes: payload.tzOffsetMinutes,
          fuelLevel: payload.fuelLevel,
          engineHours: payload.engineHours,
          notes: payload.notes,
        }
      )
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        session.flash('error', i18n.t('flash.inspections.notFound'))
        session.flash('rejectedType', UPDATE_INSPECTION_ACTION)
        return response.redirect().back()
      }
      if (error instanceof BoatInspectionLockedError) {
        session.flash('error', i18n.t('flash.inspections.locked'))
        session.flash('rejectedType', UPDATE_INSPECTION_ACTION)
        return response.redirect().back()
      }
      // Le PUT rejoué vise une inspection modifiée entre-temps (#622) : la
      // modale de résolution tranche côté client, pas un last-write-wins.
      if (error instanceof BoatInspectionConflictError) {
        session.flash('conflictData', toConflictData(error.currentInspection, boat))
        session.flash('conflictType', UPDATE_INSPECTION_ACTION)
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.inspections.updated'))
    response.redirect(`/boats/${boat.id}/reservations/${reservation.id}/inspection`)
  }

  async destroy({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { boat, reservation } = loaded
    await bouncer.with(InspectionPolicy).authorize('delete', reservation)

    const org = await this.organizationService.findOrFail(boat.organizationId)

    try {
      await this.inspectionService.deleteForReservation(
        user,
        reservation,
        Number(params.inspectionId),
        org
      )
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        session.flash('error', i18n.t('flash.inspections.notFound'))
        return response.redirect().back()
      }
      if (error instanceof BoatInspectionLockedError) {
        session.flash('error', i18n.t('flash.inspections.locked'))
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.inspections.deleted'))
    response.redirect(`/boats/${boat.id}/reservations/${reservation.id}/inspection`)
  }

  /**
   * Record the state of one checklist item (#584): `ok` on a tap, `remark` or
   * `damage` with a mandatory note. Upsert on (inspection, itemKey).
   */
  async setItem({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { reservation } = loaded
    await bouncer.with(InspectionPolicy).authorize('edit', reservation)

    const payload = await request.validateUsing(setBoatInspectionItemValidator)

    try {
      await this.inspectionService.setItem(user, reservation, Number(params.inspectionId), payload)
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        session.flash('error', i18n.t('flash.inspections.notFound'))
        return response.redirect().back()
      }
      if (error instanceof BoatInspectionLockedError) {
        session.flash('error', i18n.t('flash.inspections.locked'))
        return response.redirect().back()
      }
      if (error instanceof BoatInspectionValidationError) {
        session.flash('error', i18n.t(`flash.inspections.${error.errorCode}`))
        return response.redirect().back()
      }
      throw error
    }

    response.redirect().back()
  }

  /** Reset a checklist item back to "not inspected" by deleting its row (#584). */
  async destroyItem({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { reservation } = loaded
    await bouncer.with(InspectionPolicy).authorize('edit', reservation)

    const payload = await request.validateUsing(clearBoatInspectionItemValidator)

    try {
      await this.inspectionService.clearItem(
        user,
        reservation,
        Number(params.inspectionId),
        payload.itemKey
      )
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        session.flash('error', i18n.t('flash.inspections.notFound'))
        return response.redirect().back()
      }
      if (error instanceof BoatInspectionLockedError) {
        session.flash('error', i18n.t('flash.inspections.locked'))
        return response.redirect().back()
      }
      throw error
    }

    response.redirect().back()
  }

  /**
   * Raise an equipment action (défaut constaté) from a rental inspection (#311).
   * The boat is deduced from the resolved reservation, so it cannot be linked to
   * another boat's inspection.
   */
  async storeEquipmentAction({
    request,
    response,
    auth,
    params,
    bouncer,
    session,
    i18n,
  }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { boat, reservation } = loaded
    await bouncer.with(InspectionPolicy).authorize('view', reservation)
    await bouncer.with(EquipmentActionPolicy).authorize('create', boat)

    let inspection
    try {
      inspection = await this.inspectionService.findForReservation(
        user,
        reservation,
        Number(params.inspectionId)
      )
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        session.flash('error', i18n.t('flash.inspections.notFound'))
        session.flash('rejectedType', CREATE_INSPECTION_DEFECT_ACTION)
        return response.redirect().back()
      }
      throw error
    }

    // Un état des lieux signé ne reçoit plus de défaut (#889).
    if (inspection.lockedAt) {
      session.flash('error', i18n.t('flash.inspections.locked'))
      session.flash('rejectedType', CREATE_INSPECTION_DEFECT_ACTION)
      return response.redirect().back()
    }

    const payload = await request.validateUsing(createBoatEquipmentActionValidator)

    try {
      await this.equipmentActionService.createFromInspection(user, boat, inspection, payload)
    } catch (error) {
      if (error instanceof BoatEquipmentActionValidationError) {
        session.flash('error', i18n.t(`flash.equipmentActions.${error.errorCode}`))
        session.flash('rejectedType', CREATE_INSPECTION_DEFECT_ACTION)
        return response.redirect().back()
      }
      if (error instanceof BoatEquipmentActionNotFoundError) {
        session.flash('error', i18n.t('flash.equipmentActions.notFound'))
        session.flash('rejectedType', CREATE_INSPECTION_DEFECT_ACTION)
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.equipmentActions.created'))
    response.redirect(`/boats/${boat.id}/reservations/${reservation.id}/inspection`)
  }

  async destroyEquipmentAction({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    const loaded = await this.boatContext.resolveBoatAndReservation({ auth, params, response })
    if (!loaded) return

    const { boat, reservation } = loaded
    await bouncer.with(InspectionPolicy).authorize('view', reservation)
    await bouncer.with(EquipmentActionPolicy).authorize('delete', boat)

    // Le défaut figure sur l'état des lieux signé (#889) : il y reste.
    try {
      assertInspectionUnlocked(
        await this.inspectionService.findForReservation(
          user,
          reservation,
          Number(params.inspectionId)
        )
      )
    } catch (error) {
      if (error instanceof BoatInspectionNotFoundError) {
        session.flash('error', i18n.t('flash.inspections.notFound'))
        return response.redirect().back()
      }
      if (error instanceof BoatInspectionLockedError) {
        session.flash('error', i18n.t('flash.inspections.locked'))
        return response.redirect().back()
      }
      throw error
    }

    try {
      await this.equipmentActionService.deleteForBoat(user, boat, Number(params.actionId))
    } catch (error) {
      if (error instanceof BoatEquipmentActionNotFoundError) {
        session.flash('error', i18n.t('flash.equipmentActions.notFound'))
        return response.redirect().back()
      }
      throw error
    }

    session.flash('success', i18n.t('flash.equipmentActions.deleted'))
    response.redirect(`/boats/${boat.id}/reservations/${reservation.id}/inspection`)
  }
}
