import Boat from '#models/boat'
import Mouillage from '#models/mouillage'
import Spot from '#models/spot'
import type Port from '#models/port'
import type User from '#models/user'
import {
  MouillageHasActiveBookingError,
  MouillageHasBoatsError,
  MouillageNotFoundError,
} from '#exceptions/port_errors'
import { hasActiveMarinaBooking } from '#services/spot_service'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'

export type MouillagePayload = {
  name: string
  description?: string | null
}

@inject()
export default class MouillageService {
  /**
   * Gets a mouillage for the given port or throws MouillageNotFoundError.
   */
  async getForUserOrFail(user: User, portId: number, mouillageId: number): Promise<Mouillage> {
    if (user.organizationId === null) throw new MouillageNotFoundError()
    const orgId = user.organizationId

    const mouillage = await Mouillage.query()
      .where('id', mouillageId)
      .where('portId', portId)
      .whereHas('port', (q) => q.where('organizationId', orgId))
      .first()

    if (!mouillage) throw new MouillageNotFoundError()
    return mouillage
  }

  async getForPortOrFail(portId: number, mouillageId: number): Promise<Mouillage> {
    const mouillage = await Mouillage.query()
      .where('id', mouillageId)
      .where('portId', portId)
      .first()

    if (!mouillage) throw new MouillageNotFoundError()

    return mouillage
  }

  async createForPort(port: Port, payload: MouillagePayload) {
    return await Mouillage.create({
      portId: port.id,
      name: payload.name,
      description: payload.description ?? null,
    })
  }

  async updateForPort(mouillage: Mouillage, payload: MouillagePayload) {
    mouillage.name = payload.name
    mouillage.description = payload.description ?? null
    await mouillage.save()
    return mouillage
  }

  async deleteForPort(mouillage: Mouillage) {
    await db.transaction(async (trx) => {
      // Verrous (#1181) : une escale, un contrat, une affectation ou une place
      // créés en parallèle prennent un `FOR KEY SHARE` sur la place ou le
      // mouillage qu'ils référencent. Le `FOR UPDATE` les fait attendre notre
      // fin — ou nous fait attendre la leur, pour les voir ensuite.
      await Mouillage.query().useTransaction(trx).where('id', mouillage.id).forUpdate().select('id')
      const spots = await Spot.query()
        .useTransaction(trx)
        .where('mouillageId', mouillage.id)
        .forUpdate()
        .select('id')
      const spotIds = spots.map((s) => s.id)

      if (spotIds.length > 0) {
        const result = await Boat.query()
          .useTransaction(trx)
          .whereIn('spotId', spotIds)
          .count('id as count')
          .first()

        if (Number(result?.$extras['count'] ?? 0) > 0) throw new MouillageHasBoatsError()
      }

      // Escale active ou contrat actif sur une de ses places : la cascade
      // effacerait la réservation sans prévenir (#1181).
      if (await hasActiveMarinaBooking(trx, 'spotId', spotIds))
        throw new MouillageHasActiveBookingError(mouillage.portId)

      await mouillage.useTransaction(trx).delete()
    })
  }

  async updatePosition(mouillage: Mouillage, payload: { x: number; y: number }) {
    mouillage.positionX = payload.x
    mouillage.positionY = payload.y
    await mouillage.save()
    return mouillage
  }
}
