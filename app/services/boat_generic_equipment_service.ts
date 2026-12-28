import { BoatEquipmentNotFoundError } from '#exceptions/boat_errors'
import type Boat from '#models/boat'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import type Organization from '#models/organization'
import type User from '#models/user'
import { CloudinaryFolders } from '#services/cloudinary_service'
import MediaService from '#services/media_service'
import TagService from '#services/tag_service'
import type { BoatGenericEquipmentPayload } from '#shared/types/boat'
import { assertBoatInUserOrg, toDateOrNull, toDecimalStringOrNull } from '#utils/boat_utils'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

export type { BoatGenericEquipmentPayload }

@inject()
export default class BoatGenericEquipmentService {
  constructor(
    private mediaService: MediaService,
    private tagService: TagService
  ) {}

  async findForBoat(boatId: number, itemId: number) {
    return await BoatGenericEquipment.query().where('id', itemId).where('boatId', boatId).first()
  }

  async create(user: User, boat: Boat, payload: BoatGenericEquipmentPayload) {
    assertBoatInUserOrg(user, boat)

    const attributes = {
      boatId: boat.id,
      category: payload.category,
      name: payload.name,
      brand: payload.brand ?? null,
      model: payload.model ?? null,
      equipmentModelId: payload.equipmentModelId ?? null,
      quantity: payload.quantity ?? null,
      status: (payload.status as 'ok' | 'to_check' | 'to_replace') ?? 'ok',
      notes: payload.notes ?? null,
      purchasePrice: toDecimalStringOrNull(payload.purchasePrice),
      purchasedAt: toDateOrNull(payload.purchasedAt),
    }

    return db.transaction(async (trx) => {
      const item = await BoatGenericEquipment.create(attributes, { client: trx })
      await this.syncTags(boat, item, payload.tags, trx)
      return item
    })
  }

  /** Remplace les tags de l'équipement (#1329) ; `undefined` les laisse inchangés. */
  private async syncTags(
    boat: Boat,
    item: BoatGenericEquipment,
    names: string[] | undefined,
    trx: TransactionClientContract
  ) {
    if (names === undefined) return
    const target = { entity: 'boatGenericEquipment', id: item.id } as const
    await this.tagService.syncTags(boat.organizationId, target, names, trx)
  }

  async update(user: User, boat: Boat, itemId: number, payload: BoatGenericEquipmentPayload) {
    assertBoatInUserOrg(user, boat)

    const item = await BoatGenericEquipment.query()
      .where('id', itemId)
      .where('boatId', boat.id)
      .first()
    if (!item) throw new BoatEquipmentNotFoundError()

    item.category = payload.category
    item.name = payload.name
    item.brand = payload.brand ?? null
    item.model = payload.model ?? null
    item.equipmentModelId = payload.equipmentModelId ?? null
    item.quantity = payload.quantity ?? null
    item.status = (payload.status as 'ok' | 'to_check' | 'to_replace') ?? item.status
    item.notes = payload.notes ?? null
    // Champ absent de la requête : la donnée d'achat enregistrée est conservée.
    if (payload.purchasePrice !== undefined) {
      item.purchasePrice = toDecimalStringOrNull(payload.purchasePrice)
    }
    if (payload.purchasedAt !== undefined) {
      item.purchasedAt = toDateOrNull(payload.purchasedAt)
    }

    return db.transaction(async (trx) => {
      item.useTransaction(trx)
      await item.save()
      await this.syncTags(boat, item, payload.tags, trx)
      return item
    })
  }

  async delete(user: User, boat: Boat, itemId: number, org?: Organization) {
    assertBoatInUserOrg(user, boat)

    const item = await BoatGenericEquipment.query()
      .where('id', itemId)
      .where('boatId', boat.id)
      .first()
    if (!item) throw new BoatEquipmentNotFoundError()

    if (org) {
      await this.mediaService.deleteAllForEntity(
        'boat_generic_equipment',
        item.id,
        CloudinaryFolders.boatGenericEquipment(org.slug, boat.id, item.id),
        org
      )
    }

    await item.delete()
  }
}
