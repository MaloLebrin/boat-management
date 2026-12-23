import { BoatEquipmentNotFoundError } from '#exceptions/boat_errors'
import type Boat from '#models/boat'
import BoatSail from '#models/boat_sail'
import type Organization from '#models/organization'
import type User from '#models/user'
import { CloudinaryFolders } from '#services/cloudinary_service'
import MediaService from '#services/media_service'
import type { BoatSailPayload } from '#shared/types/boat'
import { assertBoatInUserOrg, toDateOrNull, toDecimalStringOrNull } from '#utils/boat_utils'
import { DEFAULT_EQUIPMENT_STATUS } from '#validators/boat_equipment'
import { inject } from '@adonisjs/core'

export type { BoatSailPayload }

@inject()
export default class BoatSailService {
  constructor(private mediaService: MediaService) {}

  async create(user: User, boat: Boat, payload: BoatSailPayload) {
    assertBoatInUserOrg(user, boat)

    return await BoatSail.create({
      boatId: boat.id,
      sailType: payload.sailType,
      status: payload.status ?? DEFAULT_EQUIPMENT_STATUS,
      manufacturedAt: toDateOrNull(payload.manufacturedAt),
      areaM2: payload.areaM2 ?? null,
      material: payload.material ?? null,
      reefPoints: payload.reefPoints ?? null,
      notes: payload.notes ?? null,
      purchasePrice: toDecimalStringOrNull(payload.purchasePrice),
      purchasedAt: toDateOrNull(payload.purchasedAt),
      sailmaker: payload.sailmaker ?? null,
      sailLoftId: payload.sailLoftId ?? null,
    })
  }

  async update(user: User, boat: Boat, sailId: number, payload: BoatSailPayload) {
    assertBoatInUserOrg(user, boat)

    const sail = await BoatSail.query().where('id', sailId).where('boatId', boat.id).first()
    if (!sail) throw new BoatEquipmentNotFoundError()

    sail.sailType = payload.sailType
    if (payload.status) sail.status = payload.status
    sail.manufacturedAt = toDateOrNull(payload.manufacturedAt)
    sail.areaM2 = payload.areaM2 ?? null
    sail.material = payload.material ?? null
    sail.reefPoints = payload.reefPoints ?? null
    sail.notes = payload.notes ?? null
    // Champ absent de la requête : la donnée d'achat enregistrée est conservée.
    if (payload.purchasePrice !== undefined) {
      sail.purchasePrice = toDecimalStringOrNull(payload.purchasePrice)
    }
    if (payload.purchasedAt !== undefined) {
      sail.purchasedAt = toDateOrNull(payload.purchasedAt)
    }
    sail.sailmaker = payload.sailmaker ?? null
    sail.sailLoftId = payload.sailLoftId ?? null

    await sail.save()
    return sail
  }

  async delete(user: User, boat: Boat, sailId: number, org?: Organization) {
    assertBoatInUserOrg(user, boat)

    const sail = await BoatSail.query().where('id', sailId).where('boatId', boat.id).first()
    if (!sail) throw new BoatEquipmentNotFoundError()

    if (org) {
      await this.mediaService.deleteAllForEntity(
        'boat_sail',
        sail.id,
        CloudinaryFolders.boatSail(org.slug, boat.id, sail.id),
        org
      )
    }

    await sail.delete()
  }
}
