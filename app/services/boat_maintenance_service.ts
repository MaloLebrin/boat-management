import {
  BoatMaintenanceNotFoundError,
  BoatMaintenanceValidationError,
} from '#exceptions/maintenance_errors'
import type Boat from '#models/boat'
import type {
  CreateMaintenancePayload,
  MaintenanceBoatOption,
  MaintenanceEventRow,
  MaintenanceHistoryFilters,
  MaintenanceHistorySort,
  MaintenanceTaskSubject,
} from '#shared/types/maintenance'
import {
  buildEngineCaption,
  buildSailCaption,
  computeTotalCost,
  toDateTime,
} from '#shared/helpers/maintenance'
import {
  clampInt,
  escapeLike,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import BoatEngine from '#models/boat_engine'
import BoatEnginePart from '#models/boat_engine_part'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import BoatMaintenancePart from '#models/boat_maintenance_part'
import InventoryService from '#services/inventory_service'
import BoatRig from '#models/boat_rig'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatSail from '#models/boat_sail'
import type User from '#models/user'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { assertBoatInUserOrg } from '#utils/boat_utils'

export type { CreateMaintenancePayload }

const VALID_HISTORY_SUBJECTS: readonly MaintenanceTaskSubject[] = [
  'boat',
  'hull',
  'engine',
  'sail',
  'rig',
  'electrical',
  'plumbing',
  'safety',
  'deck',
  'other',
]
const VALID_HISTORY_SORTS: readonly MaintenanceHistorySort[] = ['recent', 'oldest']
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Renvoie la date `yyyy-MM-dd` telle quelle si valide, sinon `''`. */
function normalizeIsoDate(value: unknown): string {
  const trimmed = toTrimmedStringOrUndefined(value)
  return trimmed && ISO_DATE_RE.test(trimmed) ? trimmed : ''
}

@inject()
export default class BoatMaintenanceService {
  constructor(private inventoryService: InventoryService) {}

  /**
   * Historique d'entretien d'un bateau, pièces préchargées.
   *
   * **Le cloisonnement est de la responsabilité de l'appelant** : cette
   * méthode ne filtre que sur `boat.id`. Elle recevait auparavant un `_user`
   * dont elle ne faisait rien — une signature qui laissait attendre une
   * garantie qu'elle n'offrait pas (#781). Le paramètre est retiré plutôt que
   * honoré : les deux appelants ont déjà résolu le bateau pour leur
   * utilisateur (`getOwnedBoat` par le pivot `boat_owners` côté portail,
   * `resolveBoat` par l'organisation côté export CSV), et un
   * `assertBoatInUserOrg` ici casserait justement le portail — un
   * propriétaire peut être membre d'une organisation autre que celle portée
   * par son `user.organizationId`.
   */
  async listForBoat(boat: Boat, options: { limit?: number } = {}) {
    const query = BoatMaintenanceEvent.query()
      .where('boatId', boat.id)
      .preload('parts')
      .orderBy('performedAt', 'desc')
      .orderBy('id', 'desc')

    // Fiche bateau (#1069) : les `limit` interventions les plus récentes.
    // Sans borne, tout l'historique (portail propriétaire, export CSV, PDF).
    if (options.limit !== undefined) query.limit(options.limit)

    return await query
  }

  /**
   * Compteurs de l'onglet Historique (#1069), sur tout l'historique et non sur
   * la page chargée : nombre total d'interventions, et interventions / pièces
   * depuis `recentSince` (`YYYY-MM-DD`). Une seule requête.
   */
  async historySummaryForBoat(
    boat: Boat,
    recentSince: string
  ): Promise<{ total: number; recentEventCount: number; recentPartCount: number }> {
    const row = await db
      .from('boat_maintenance_events')
      .where('boat_id', boat.id)
      .select(
        db.raw('count(*)::int as total'),
        db.raw('(count(*) filter (where performed_at >= ?))::int as recent_events', [recentSince]),
        db.raw(
          `(select count(*)::int from boat_maintenance_parts p
             join boat_maintenance_events e on e.id = p.maintenance_event_id
            where e.boat_id = ? and e.performed_at >= ?) as recent_parts`,
          [boat.id, recentSince]
        )
      )
      .first()

    return {
      total: Number(row?.total ?? 0),
      recentEventCount: Number(row?.recent_events ?? 0),
      recentPartCount: Number(row?.recent_parts ?? 0),
    }
  }

  async createForBoat(user: User, boat: Boat, payload: CreateMaintenancePayload) {
    assertBoatInUserOrg(
      user,
      boat,
      () => new BoatMaintenanceValidationError('Invalid boat', 'invalidBoat')
    )

    let boatEngineId: number | null = null
    let boatSailId: number | null = null
    let boatRigId: number | null = null
    let boatSafetyEquipmentId: number | null = null
    let engineCaption: string | null = null
    let sailCaption: string | null = null

    switch (payload.subject) {
      case 'boat':
      case 'hull':
      case 'electrical':
      case 'plumbing':
      case 'deck':
      case 'other':
        break
      case 'safety': {
        if (payload.boatSafetyEquipmentId) {
          const item = await BoatSafetyEquipment.query()
            .select('id')
            .where('id', payload.boatSafetyEquipmentId)
            .where('boatId', boat.id)
            .first()
          if (!item) {
            throw new BoatMaintenanceValidationError(
              'Safety equipment does not belong to this boat',
              'safetyEquipmentNotBelongs'
            )
          }
          boatSafetyEquipmentId = item.id
        }
        break
      }
      case 'engine': {
        let caption = payload.engineCaption?.trim() || null
        if (payload.boatEngineId) {
          const engine = await BoatEngine.query()
            .where('id', payload.boatEngineId)
            .where('boatId', boat.id)
            .first()
          if (!engine) {
            throw new BoatMaintenanceValidationError(
              'Engine does not belong to this boat',
              'engineNotBelongs'
            )
          }
          boatEngineId = engine.id
          if (!caption) caption = buildEngineCaption(engine)
        }
        if (!caption) {
          throw new BoatMaintenanceValidationError(
            'engineCaption is required for engine maintenance',
            'engineCaptionRequired'
          )
        }
        engineCaption = caption
        break
      }
      case 'sail': {
        let caption = payload.sailCaption?.trim() || null
        if (payload.boatSailId) {
          const sail = await BoatSail.query()
            .where('id', payload.boatSailId)
            .where('boatId', boat.id)
            .first()
          if (!sail) {
            throw new BoatMaintenanceValidationError(
              'Sail does not belong to this boat',
              'sailNotBelongs'
            )
          }
          boatSailId = sail.id
          if (!caption) caption = buildSailCaption(sail)
        }
        if (!caption) {
          throw new BoatMaintenanceValidationError(
            'sailCaption is required for sail maintenance',
            'sailCaptionRequired'
          )
        }
        sailCaption = caption
        break
      }
      case 'rig': {
        const rigId = payload.boatRigId
        if (!rigId) {
          throw new BoatMaintenanceValidationError(
            'boatRigId is required for rig maintenance',
            'rigIdRequired'
          )
        }
        const rig = await BoatRig.query().where('id', rigId).where('boatId', boat.id).first()
        if (!rig) {
          throw new BoatMaintenanceValidationError(
            'Rig does not belong to this boat',
            'rigNotBelongs'
          )
        }
        boatRigId = rig.id
        break
      }
      default:
        throw new BoatMaintenanceValidationError('Invalid subject', 'invalidSubject')
    }

    const notes = payload.notes?.trim() ? payload.notes.trim() : null

    return await db.transaction(async (trx) => {
      const event = await BoatMaintenanceEvent.create(
        {
          boatId: boat.id,
          organizationId: boat.organizationId,
          subject: payload.subject,
          boatEngineId,
          boatSailId,
          boatRigId,
          boatSafetyEquipmentId,
          engineCaption,
          sailCaption,
          performedAt: toDateTime(payload.performedAt),
          title: payload.title.trim(),
          notes,
        },
        { client: trx }
      )

      const cleanParts =
        payload.parts
          ?.map((p) => ({
            name: (p.name ?? '').trim(),
            quantity: p.quantity?.trim() ? Number.parseInt(p.quantity.trim(), 10) : null,
            notes: p.notes?.trim() ? p.notes.trim() : null,
            enginePartId: p.enginePartId ?? null,
            unitPrice: p.unitPrice ?? null,
          }))
          .filter((p) => p.name.length > 0) ?? []

      for (const p of cleanParts) {
        if (p.quantity !== null && (!Number.isInteger(p.quantity) || p.quantity < 1)) {
          throw new BoatMaintenanceValidationError(
            'Each part quantity must be a positive integer',
            'partQtyInvalid'
          )
        }
      }

      if (cleanParts.length) {
        await BoatMaintenancePart.createMany(
          cleanParts.map((p) => ({
            maintenanceEventId: event.id,
            name: p.name,
            quantity: p.quantity,
            notes: p.notes,
            enginePartId: p.enginePartId,
            unitPrice: p.unitPrice,
          })),
          { client: trx }
        )

        // Pièces reliées à l'inventaire (#892) : la sortie se fait dans le stock
        // central (mouvement `consumption`), le `stock` local n'y fait plus foi.
        const catalogParts = cleanParts.filter((p) => p.enginePartId !== null)
        const fromInventory = await this.inventoryService.consumeForMaintenance(trx, {
          organizationId: boat.organizationId,
          maintenanceEventId: event.id,
          userId: user.id,
          parts: catalogParts.map((p) => ({
            enginePartId: p.enginePartId!,
            quantity: p.quantity ?? 1,
          })),
        })

        // Decrement stock atomically to avoid read-modify-write race conditions
        for (const p of catalogParts.filter((part) => !fromInventory.has(part.enginePartId!))) {
          const used = p.quantity ?? 1
          await BoatEnginePart.query({ client: trx })
            .where('id', p.enginePartId!)
            .update({
              stock: db.raw(
                'CASE WHEN stock IS NOT NULL THEN CASE WHEN stock < ? THEN 0 ELSE stock - ? END ELSE NULL END',
                [used, used]
              ),
              wearState: db.raw(
                `CASE WHEN stock IS NOT NULL AND stock <= ? AND wear_state != 'damaged' THEN 'to_replace' ELSE wear_state END`,
                [used]
              ),
            })
        }
      }

      await event.load('parts')
      return event
    })
  }

  async deleteForBoat(user: User, boat: Boat, eventId: number) {
    assertBoatInUserOrg(user, boat, () => new BoatMaintenanceNotFoundError())

    const event = await BoatMaintenanceEvent.query()
      .where('id', eventId)
      .where('boatId', boat.id)
      .first()

    if (!event) throw new BoatMaintenanceNotFoundError()

    // Les sorties de stock de l'entretien reviennent à l'inventaire (#892).
    await db.transaction(async (trx) => {
      await this.inventoryService.reverseForMaintenance(trx, event.id, user.id)
      event.useTransaction(trx)
      await event.delete()
    })
  }

  /**
   * Lists maintenance events for a specific engine.
   */
  async listEventsForEngine(boatId: number, engineId: number) {
    return await BoatMaintenanceEvent.query()
      .where('boatId', boatId)
      .where('boatEngineId', engineId)
      .preload('parts')
      .orderBy('performedAt', 'desc')
  }

  /**
   * Normalise les paramètres de query de l'historique (recherche / filtres /
   * tri / pagination) via les helpers partagés — voir `shared/helpers/query.ts`.
   */
  normalizeHistoryQuery(raw: Record<string, unknown>): MaintenanceHistoryFilters {
    const q = toTrimmedStringOrUndefined(raw.q) ?? ''
    const subject = normalizeEnum(raw.subject, VALID_HISTORY_SUBJECTS, '' as const)
    const boatId = toIntegerOrUndefined(raw.boatId)
    const sort = normalizeEnum(raw.sort, VALID_HISTORY_SORTS, 'recent' as const)
    const page = clampInt(toIntegerOrUndefined(raw.page) ?? 1, 1, 10_000)
    const perPage = clampInt(toIntegerOrUndefined(raw.perPage) ?? 20, 5, 100)

    return {
      q,
      subject,
      boatId: boatId !== undefined && boatId > 0 ? boatId : null,
      dateFrom: normalizeIsoDate(raw.dateFrom),
      dateTo: normalizeIsoDate(raw.dateTo),
      sort,
      page,
      perPage,
    }
  }

  /** Mappe un événement (parts préchargées) vers la ligne envoyée au frontend. */
  #toEventRow(ev: BoatMaintenanceEvent, boatName: string): MaintenanceEventRow {
    const parts = ev.parts.map((p) => {
      const price = p.unitPrice !== null ? Number.parseFloat(p.unitPrice) : null
      return {
        id: p.id,
        name: p.name,
        quantity: p.quantity,
        unitPrice: price,
        totalCost: price !== null ? Math.round(price * (p.quantity ?? 1) * 100) / 100 : null,
        enginePartId: p.enginePartId,
      }
    })
    return {
      id: ev.id,
      boatId: ev.boatId,
      boatName,
      subject: ev.subject,
      title: ev.title,
      notes: ev.notes,
      performedAt: ev.performedAt.toISODate()!,
      engineCaption: ev.engineCaption,
      sailCaption: ev.sailCaption,
      boatEngineId: ev.boatEngineId,
      boatSailId: ev.boatSailId,
      boatRigId: ev.boatRigId,
      boatSafetyEquipmentId: ev.boatSafetyEquipmentId,
      parts,
      totalCost: computeTotalCost(parts),
    }
  }

  /**
   * Construit la requête d'historique filtrée (sans tri/pagination) partagée
   * par `getHistoryForOrg` (vue paginée) et `getHistoryEventsForPdf` (export
   * complet) — voir #362.
   */
  async #buildFilteredHistoryQuery(user: User, filters: MaintenanceHistoryFilters) {
    const boatOptions: MaintenanceBoatOption[] = []
    const boatMap = new Map<number, string>()

    if (!user.organizationId) return { filtered: null, boatMap, boatOptions }

    const boatModule = await import('#models/boat')
    const Boat = boatModule.default
    const boats = await Boat.query()
      .select('id', 'name')
      .where('organizationId', user.organizationId)
      .orderBy('name', 'asc')
    const boatIds = boats.map((b) => b.id)
    for (const b of boats) {
      boatMap.set(b.id, b.name)
      boatOptions.push({ id: b.id, name: b.name })
    }

    if (boatIds.length === 0) return { filtered: null, boatMap, boatOptions }

    const filtered = BoatMaintenanceEvent.query().whereIn('boatId', boatIds)

    if (filters.subject) filtered.where('subject', filters.subject)
    if (filters.boatId !== null && boatMap.has(filters.boatId)) {
      filtered.where('boatId', filters.boatId)
    }
    if (filters.dateFrom) filtered.where('performedAt', '>=', filters.dateFrom)
    if (filters.dateTo) filtered.where('performedAt', '<=', filters.dateTo)
    if (filters.q) {
      const needle = `%${escapeLike(filters.q)}%`
      const lowered = filters.q.toLowerCase()
      const matchIds = boats.filter((b) => b.name.toLowerCase().includes(lowered)).map((b) => b.id)
      filtered.where((sub) => {
        sub.whereILike('title', needle)
        if (matchIds.length) sub.orWhereIn('boatId', matchIds)
      })
    }

    return { filtered, boatMap, boatOptions }
  }

  /**
   * Historique de maintenance filtré et paginé pour toute l'organisation.
   * Les stats sont calculées sur l'ensemble filtré complet (pas seulement la
   * page courante).
   */
  async getHistoryForOrg(user: User, rawQuery: Record<string, unknown> = {}) {
    const filters = this.normalizeHistoryQuery(rawQuery)

    const emptyResult = {
      events: {
        data: [] as MaintenanceEventRow[],
        meta: { total: 0, perPage: filters.perPage, currentPage: filters.page, lastPage: 1 },
      },
      stats: { totalEvents: 0, totalParts: 0, totalBoats: 0, totalCost: null as number | null },
      filters,
      boatOptions: [] as MaintenanceBoatOption[],
    }

    if (!user.organizationId) return emptyResult

    const { filtered, boatMap, boatOptions } = await this.#buildFilteredHistoryQuery(user, filters)

    if (!filtered) return { ...emptyResult, boatOptions }

    // Stats sur l'ensemble filtré complet.
    const [eventsCountRow] = await filtered.clone().count('* as total').pojo<{ total: number }>()
    const [boatsCountRow] = await filtered
      .clone()
      .countDistinct('boat_id as total')
      .pojo<{ total: number }>()
    const filteredParts = await BoatMaintenancePart.query().whereIn(
      'maintenanceEventId',
      filtered.clone().select('id')
    )
    const totalCost = computeTotalCost(
      filteredParts.map((p) => ({
        unitPrice: p.unitPrice !== null ? Number.parseFloat(p.unitPrice) : null,
        quantity: p.quantity,
      }))
    )

    const paginator = await filtered
      .preload('parts')
      .orderBy('performedAt', filters.sort === 'recent' ? 'desc' : 'asc')
      .orderBy('id', 'desc')
      .paginate(filters.page, filters.perPage)

    const data = paginator.all().map((ev) => this.#toEventRow(ev, boatMap.get(ev.boatId) ?? ''))

    return {
      events: {
        data,
        meta: {
          total: paginator.total,
          perPage: paginator.perPage,
          currentPage: paginator.currentPage,
          lastPage: paginator.lastPage,
        },
      },
      stats: {
        totalEvents: Number(eventsCountRow?.total ?? 0),
        totalParts: filteredParts.length,
        totalBoats: Number(boatsCountRow?.total ?? 0),
        totalCost,
      },
      filters,
      boatOptions,
    }
  }

  /**
   * Nombre d'interventions d'un export de l'historique (#879) — décide s'il
   * part dans la réponse ou en arrière-plan.
   */
  async countHistoryEvents(user: User, rawQuery: Record<string, unknown> = {}): Promise<number> {
    const filters = this.normalizeHistoryQuery(rawQuery)
    if (!user.organizationId) return 0
    const { filtered } = await this.#buildFilteredHistoryQuery(user, filters)
    if (!filtered) return 0
    const [row] = await filtered.clone().count('* as total').pojo<{ total: number | string }>()
    return Number(row?.total ?? 0)
  }

  /**
   * Historique de maintenance filtré pour toute l'organisation, sans
   * pagination — utilisé pour l'export PDF (#362) qui doit couvrir tout le
   * jeu de résultats filtré, pas seulement la page affichée à l'écran.
   */
  async getHistoryEventsForPdf(user: User, rawQuery: Record<string, unknown> = {}) {
    const filters = this.normalizeHistoryQuery(rawQuery)

    if (!user.organizationId) {
      return { events: [] as MaintenanceEventRow[], filters, boatName: null as string | null }
    }

    const { filtered, boatMap } = await this.#buildFilteredHistoryQuery(user, filters)

    if (!filtered) {
      return { events: [] as MaintenanceEventRow[], filters, boatName: null as string | null }
    }

    const events = await filtered
      .preload('parts')
      .orderBy('performedAt', filters.sort === 'recent' ? 'desc' : 'asc')
      .orderBy('id', 'desc')

    const data = events.map((ev) => this.#toEventRow(ev, boatMap.get(ev.boatId) ?? ''))
    const boatName = filters.boatId !== null ? (boatMap.get(filters.boatId) ?? null) : null

    return { events: data, filters, boatName }
  }
}
