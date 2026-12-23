import { BoatEquipmentNotFoundError } from '#exceptions/boat_errors'
import type Boat from '#models/boat'
import BoatEnginePart from '#models/boat_engine_part'
import type Organization from '#models/organization'
import type User from '#models/user'
import { CloudinaryFolders } from '#services/cloudinary_service'
import InventoryService from '#services/inventory_service'
import MediaService from '#services/media_service'
import TagService from '#services/tag_service'
import { LOW_STOCK_CAP } from '#shared/constants/dashboard_widgets'
import type { BoatEnginePartPayload, PartWearState } from '#shared/types/boat'
import type { DashboardLowStockParts } from '#shared/types/dashboard'
import { assertBoatInUserOrg, toDateOrNull, toDecimalStringOrNull } from '#utils/boat_utils'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

export type { BoatEnginePartPayload }

@inject()
export default class BoatEnginePartService {
  constructor(
    private mediaService: MediaService,
    private inventoryService: InventoryService,
    private tagService: TagService
  ) {}

  /** Remplace les tags de la pièce (#1255) ; `undefined` les laisse inchangés. */
  private async syncTags(
    boat: Boat,
    part: BoatEnginePart,
    names: string[] | undefined,
    trx: TransactionClientContract
  ) {
    if (names === undefined) return
    const target = { entity: 'boatEnginePart', id: part.id } as const
    await this.tagService.syncTags(boat.organizationId, target, names, trx)
  }

  async listForEngine(engineId: number) {
    return await BoatEnginePart.query()
      .where('boatEngineId', engineId)
      .preload('inventoryItem')
      .orderBy('id', 'asc')
  }

  async findForEngine(engineId: number, partId: number) {
    return await BoatEnginePart.query()
      .where('id', partId)
      .where('boatEngineId', engineId)
      .preload('inventoryItem')
      .first()
  }

  /**
   * Pièces du moteur sous leur seuil d'alerte. Une pièce reliée à
   * l'inventaire (#892) est jugée sur la quantité et le seuil de l'article,
   * les autres sur leurs compteurs locaux (seuil renseigné).
   */
  async listLowStock(engineId: number) {
    return await BoatEnginePart.query()
      .where('boatEngineId', engineId)
      .leftJoin('inventory_items', 'inventory_items.id', 'boat_engine_parts.inventory_item_id')
      .where((q) => {
        q.where((local) => {
          local
            .whereNull('boat_engine_parts.inventory_item_id')
            .whereNotNull('boat_engine_parts.min_stock_alert')
            .whereRaw('boat_engine_parts.stock <= boat_engine_parts.min_stock_alert')
        }).orWhere((linked) => {
          linked
            .whereNotNull('inventory_items.min_quantity')
            .whereRaw('inventory_items.quantity <= inventory_items.min_quantity')
        })
      })
      .select('boat_engine_parts.*')
      .preload('inventoryItem')
      .orderBy('boat_engine_parts.designation', 'asc')
  }

  /**
   * Widget « Pièces manquantes » : pièces de toute la flotte sous leur seuil
   * d'alerte (`stock <= min_stock_alert`, seuil renseigné) ou à remplacer
   * (`wear_state` `to_replace` / `damaged`). Une requête : compteurs exacts par
   * fonctions fenêtre, lignes plafonnées, ruptures d'abord. Jamais `null` (#478).
   */
  async listAlertsForBoats(
    boatIds: number[],
    limit: number = LOW_STOCK_CAP
  ): Promise<DashboardLowStockParts> {
    const empty: DashboardLowStockParts = {
      items: [],
      total: 0,
      lowStockCount: 0,
      toReplaceCount: 0,
      inventoryLowCount: 0,
    }
    if (boatIds.length === 0) return empty

    // Une pièce reliée à l'inventaire (#892) remonte par l'article, pas par
    // son compteur local qui ne fait plus foi.
    const lowStock =
      'boat_engine_parts.inventory_item_id is null and boat_engine_parts.min_stock_alert is not null and boat_engine_parts.stock <= boat_engine_parts.min_stock_alert'
    const toReplace = "boat_engine_parts.wear_state in ('to_replace', 'damaged')"

    const rows = await BoatEnginePart.query()
      .join('boat_engines', 'boat_engines.id', 'boat_engine_parts.boat_engine_id')
      .whereIn('boat_engines.boat_id', boatIds)
      .where((q) => {
        q.whereRaw(lowStock).orWhereRaw(toReplace)
      })
      .select('boat_engine_parts.*')
      .select(db.raw('count(*) over() as window_total'))
      .select(db.raw(`sum(case when ${lowStock} then 1 else 0 end) over() as low_stock_total`))
      .select(db.raw(`sum(case when ${toReplace} then 1 else 0 end) over() as to_replace_total`))
      .select(db.raw(`case when ${lowStock} then 0 else 1 end as alert_rank`))
      .preload('engine', (q) =>
        q
          .select(['id', 'boatId', 'brand', 'model', 'kind'])
          .preload('boat', (b) => b.select(['id', 'name']))
      )
      .orderBy('alert_rank', 'asc')
      .orderBy('boat_engine_parts.designation', 'asc')
      .orderBy('boat_engine_parts.id', 'asc')
      .limit(limit)

    const first = rows[0]?.$extras
    return {
      total: Number(first?.window_total ?? 0),
      lowStockCount: Number(first?.low_stock_total ?? 0),
      toReplaceCount: Number(first?.to_replace_total ?? 0),
      inventoryLowCount: 0,
      items: rows.map((part) => ({
        id: part.id,
        boatId: part.engine.boatId,
        boatName: part.engine.boat?.name ?? `#${part.engine.boatId}`,
        engineId: part.boatEngineId,
        engineBrand: part.engine.brand,
        engineModel: part.engine.model,
        engineKind: part.engine.kind,
        designation: part.designation,
        reference: part.reference,
        stock: part.stock,
        minStockAlert: part.minStockAlert,
        wearState: (part.wearState as PartWearState | null) ?? null,
        reason: Number(part.$extras.alert_rank) === 0 ? 'low_stock' : 'to_replace',
      })),
    }
  }

  async create(user: User, boat: Boat, engineId: number, payload: BoatEnginePartPayload) {
    assertBoatInUserOrg(user, boat)

    const engine = boat.engines.find((e) => e.id === engineId)
    if (!engine) throw new BoatEquipmentNotFoundError()
    await this.inventoryService.assertInOrganization(
      boat.organizationId,
      payload.inventoryItemId ?? null
    )

    const attributes = {
      inventoryItemId: payload.inventoryItemId ?? null,
      boatEngineId: engineId,
      designation: payload.designation,
      reference: payload.reference ?? null,
      stock: payload.stock ?? null,
      minStockAlert: payload.minStockAlert ?? null,
      supplier: payload.supplier ?? null,
      notes: payload.notes ?? null,
      wearState: payload.wearState ?? null,
      purchasePrice: toDecimalStringOrNull(payload.purchasePrice),
      purchasedAt: toDateOrNull(payload.purchasedAt),
    }

    return db.transaction(async (trx) => {
      const part = await BoatEnginePart.create(attributes, { client: trx })
      await this.syncTags(boat, part, payload.tags, trx)
      return part
    })
  }

  async update(
    user: User,
    boat: Boat,
    engineId: number,
    partId: number,
    payload: BoatEnginePartPayload
  ) {
    assertBoatInUserOrg(user, boat)

    const engine = boat.engines.find((e) => e.id === engineId)
    if (!engine) throw new BoatEquipmentNotFoundError()

    const part = await BoatEnginePart.query()
      .where('id', partId)
      .where('boatEngineId', engineId)
      .first()
    if (!part) throw new BoatEquipmentNotFoundError()

    part.designation = payload.designation
    part.reference = payload.reference ?? null
    part.stock = payload.stock ?? null
    if (payload.minStockAlert !== undefined) part.minStockAlert = payload.minStockAlert
    part.supplier = payload.supplier ?? null
    part.notes = payload.notes ?? null
    part.wearState = payload.wearState ?? null
    part.purchasePrice = toDecimalStringOrNull(payload.purchasePrice)
    part.purchasedAt = toDateOrNull(payload.purchasedAt)
    if (payload.inventoryItemId !== undefined) {
      await this.inventoryService.assertInOrganization(boat.organizationId, payload.inventoryItemId)
      part.inventoryItemId = payload.inventoryItemId
    }

    return db.transaction(async (trx) => {
      part.useTransaction(trx)
      await part.save()
      await this.syncTags(boat, part, payload.tags, trx)
      return part
    })
  }

  async delete(user: User, boat: Boat, engineId: number, partId: number, org?: Organization) {
    assertBoatInUserOrg(user, boat)

    const engine = boat.engines.find((e) => e.id === engineId)
    if (!engine) throw new BoatEquipmentNotFoundError()

    const part = await BoatEnginePart.query()
      .where('id', partId)
      .where('boatEngineId', engineId)
      .first()
    if (!part) throw new BoatEquipmentNotFoundError()

    if (org) {
      await this.mediaService.deleteAllForEntity(
        'boat_engine_part',
        part.id,
        CloudinaryFolders.boatEnginePart(org.slug, boat.id, engineId, part.id),
        org
      )
    }

    await part.delete()
  }
}
