import { InstrumentDeviceNotFoundError } from '#exceptions/instrument_errors'
import type Boat from '#models/boat'
import BoatInstrumentDevice from '#models/boat_instrument_device'
import TagService from '#services/tag_service'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'

/**
 * Tags d'un appareil du bus (#1329). Un appareil n'a pas de `boat_id` : il
 * appartient au bateau par sa source.
 */
@inject()
export default class InstrumentDeviceTagService {
  constructor(private tagService: TagService) {}

  /** Remplace les tags d'un appareil du bateau ; une liste vide les retire. */
  async sync(
    boat: Pick<Boat, 'id' | 'organizationId'>,
    deviceId: number,
    names: string[]
  ): Promise<void> {
    const device = await BoatInstrumentDevice.query()
      .select('id')
      .where('id', deviceId)
      .whereHas('source', (source) => source.where('boatId', boat.id))
      .first()
    if (!device) throw new InstrumentDeviceNotFoundError()

    await db.transaction((trx) =>
      this.tagService.syncTags(
        boat.organizationId,
        { entity: 'boatInstrumentDevice', id: device.id },
        names,
        trx
      )
    )
  }
}
