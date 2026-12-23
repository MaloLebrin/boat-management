import { BoatEquipmentNotFoundError } from '#exceptions/boat_errors'
import type Boat from '#models/boat'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import type Organization from '#models/organization'
import type User from '#models/user'
import { CloudinaryFolders } from '#services/cloudinary_service'
import MediaService from '#services/media_service'
import type { BoatSafetyEquipmentPayload } from '#shared/types/boat'
import { assertBoatInUserOrg, toDateOrNull, toDecimalStringOrNull } from '#utils/boat_utils'
import { inject } from '@adonisjs/core'

export type { BoatSafetyEquipmentPayload }

@inject()
export default class BoatSafetyEquipmentService {
  constructor(private mediaService: MediaService) {}

  async findForBoat(boatId: number, itemId: number) {
    return await BoatSafetyEquipment.query().where('id', itemId).where('boatId', boatId).first()
  }

  async create(user: User, boat: Boat, payload: BoatSafetyEquipmentPayload) {
    assertBoatInUserOrg(user, boat)

    return await BoatSafetyEquipment.create({
      boatId: boat.id,
      equipmentType: payload.equipmentType,
      quantity: payload.quantity ?? null,
      expiryDate: toDateOrNull(payload.expiryDate),
      status: (payload.status as 'ok' | 'to_check' | 'expired') ?? 'ok',
      notes: payload.notes ?? null,
      purchasePrice: toDecimalStringOrNull(payload.purchasePrice),
      purchasedAt: toDateOrNull(payload.purchasedAt),
    })
  }

  async update(user: User, boat: Boat, itemId: number, payload: BoatSafetyEquipmentPayload) {
    assertBoatInUserOrg(user, boat)

    const item = await BoatSafetyEquipment.query()
      .where('id', itemId)
      .where('boatId', boat.id)
      .first()
    if (!item) throw new BoatEquipmentNotFoundError()

    item.equipmentType = payload.equipmentType
    item.quantity = payload.quantity ?? null
    item.expiryDate = toDateOrNull(payload.expiryDate)
    item.status = (payload.status as 'ok' | 'to_check' | 'expired') ?? item.status
    item.notes = payload.notes ?? null
    // Champ absent de la requête : la donnée d'achat enregistrée est conservée.
    if (payload.purchasePrice !== undefined) {
      item.purchasePrice = toDecimalStringOrNull(payload.purchasePrice)
    }
    if (payload.purchasedAt !== undefined) {
      item.purchasedAt = toDateOrNull(payload.purchasedAt)
    }

    await item.save()
    return item
  }

  async delete(user: User, boat: Boat, itemId: number, org?: Organization) {
    assertBoatInUserOrg(user, boat)

    const item = await BoatSafetyEquipment.query()
      .where('id', itemId)
      .where('boatId', boat.id)
      .first()
    if (!item) throw new BoatEquipmentNotFoundError()

    if (org) {
      await this.mediaService.deleteAllForEntity(
        'boat_safety_equipment',
        item.id,
        CloudinaryFolders.boatSafetyEquipment(org.slug, boat.id, item.id),
        org
      )
    }

    await item.delete()
  }
}
