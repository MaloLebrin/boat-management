import type Boat from '#models/boat'
import BoatRig from '#models/boat_rig'
import type Organization from '#models/organization'
import type User from '#models/user'
import { CloudinaryFolders } from '#services/cloudinary_service'
import MediaService from '#services/media_service'
import TagService from '#services/tag_service'
import type { BoatRigPayload } from '#shared/types/boat'
import { assertBoatInUserOrg, toDateOrNull } from '#utils/boat_utils'
import { DEFAULT_EQUIPMENT_STATUS } from '#validators/boat_equipment'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'

export type { BoatRigPayload }

@inject()
export default class BoatRigService {
  constructor(
    private mediaService: MediaService,
    private tagService: TagService
  ) {}

  async findForBoat(boatId: number) {
    return await BoatRig.query().where('boatId', boatId).first()
  }

  async upsert(user: User, boat: Boat, payload: BoatRigPayload) {
    assertBoatInUserOrg(user, boat)

    return db.transaction(async (trx) => {
      let rig = await BoatRig.query({ client: trx }).where('boatId', boat.id).first()

      if (rig) {
        rig.rigType = payload.rigType
        if (payload.status) rig.status = payload.status
        rig.manufacturedAt = toDateOrNull(payload.manufacturedAt)
        rig.mastCount = payload.mastCount ?? null
        rig.spreaders = payload.spreaders ?? null
        rig.notes = payload.notes ?? null
        await rig.save()
      } else {
        rig = await BoatRig.create(
          {
            boatId: boat.id,
            rigType: payload.rigType,
            status: payload.status ?? DEFAULT_EQUIPMENT_STATUS,
            manufacturedAt: toDateOrNull(payload.manufacturedAt),
            mastCount: payload.mastCount ?? null,
            spreaders: payload.spreaders ?? null,
            notes: payload.notes ?? null,
          },
          { client: trx }
        )
      }

      // Tags (#1329) : absents de la requête, ils restent inchangés.
      if (payload.tags !== undefined) {
        const target = { entity: 'boatRig', id: rig.id } as const
        await this.tagService.syncTags(boat.organizationId, target, payload.tags, trx)
      }
      return rig
    })
  }

  async delete(user: User, boat: Boat, org?: Organization) {
    assertBoatInUserOrg(user, boat)

    const rig = await BoatRig.query().where('boatId', boat.id).first()
    if (!rig) return

    if (org) {
      await this.mediaService.deleteAllForEntity(
        'boat_rig',
        rig.id,
        CloudinaryFolders.boatRig(org.slug, boat.id),
        org
      )
    }

    await rig.delete()
  }
}
