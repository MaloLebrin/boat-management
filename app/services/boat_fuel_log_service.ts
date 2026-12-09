import { BoatFuelLogNotFoundError, BoatFuelLogValidationError } from '#exceptions/fuel_log_errors'
import BoatEngine from '#models/boat_engine'
import BoatFuelLog from '#models/boat_fuel_log'
import type Boat from '#models/boat'
import type User from '#models/user'
import type { CreateFuelLogPayload } from '#shared/types/fuel_log'
import { toDateTime } from '#shared/helpers/date'
import { assertBoatInUserOrg } from '#utils/boat_utils'

export type { CreateFuelLogPayload }

export default class BoatFuelLogService {
  /**
   * Avitaillements d'un bateau. Sans `limit`, tout l'historique (export CSV) ;
   * avec `limit` (fiche bateau, #1069), les plus récents seulement.
   */
  async listForBoat(user: User, boat: Boat, options: { limit?: number } = {}) {
    assertBoatInUserOrg(user, boat)

    const query = BoatFuelLog.query()
      .where('boatId', boat.id)
      .orderBy('fueledAt', 'desc')
      .orderBy('id', 'desc')

    if (options.limit !== undefined) query.limit(options.limit)

    return await query
  }

  /**
   * Total des avitaillements et cumul de litres sur tout l'historique
   * (en-tête de l'onglet, #1069). Une seule requête.
   */
  async summaryForBoat(user: User, boat: Boat): Promise<{ total: number; totalLiters: number }> {
    assertBoatInUserOrg(user, boat)

    const row = await BoatFuelLog.query()
      .where('boatId', boat.id)
      .count('* as total')
      .sum('quantity_liters as liters')
      .first()

    return {
      total: Number(row?.$extras.total ?? 0),
      totalLiters: Number(row?.$extras.liters ?? 0),
    }
  }

  async createForBoat(user: User, boat: Boat, payload: CreateFuelLogPayload) {
    assertBoatInUserOrg(user, boat)

    let engineFuel: string | null = null

    if (payload.boatEngineId) {
      const engine = await BoatEngine.query()
        .select('id', 'fuel')
        .where('id', payload.boatEngineId)
        .where('boatId', boat.id)
        .first()

      if (!engine) {
        throw new BoatFuelLogValidationError(
          'Engine does not belong to this boat',
          'engineNotBelongs'
        )
      }

      engineFuel = engine.fuel
    }

    if (
      payload.pricePerLiter !== null &&
      payload.pricePerLiter !== undefined &&
      payload.totalCost !== null &&
      payload.totalCost !== undefined
    ) {
      const expectedTotalCost = payload.quantityLiters * payload.pricePerLiter
      if (Math.abs(payload.totalCost - expectedTotalCost) >= 0.01) {
        throw new BoatFuelLogValidationError(
          'Total cost is inconsistent with quantity and price per liter',
          'inconsistentCost'
        )
      }
    }

    const fueledAt = toDateTime(payload.fueledAt)

    return await BoatFuelLog.create({
      boatId: boat.id,
      organizationId: boat.organizationId,
      boatEngineId: payload.boatEngineId ?? null,
      fueledAt,
      quantityLiters: String(payload.quantityLiters),
      pricePerLiter:
        payload.pricePerLiter !== null && payload.pricePerLiter !== undefined
          ? String(payload.pricePerLiter)
          : null,
      totalCost:
        payload.totalCost !== null && payload.totalCost !== undefined
          ? String(payload.totalCost)
          : null,
      engineHoursAtFueling:
        payload.engineHoursAtFueling !== null && payload.engineHoursAtFueling !== undefined
          ? String(payload.engineHoursAtFueling)
          : null,
      // Le formulaire pré-remplit déjà le carburant depuis le moteur choisi ;
      // ce repli couvre les envois qui ne passent pas par lui (file d'attente
      // hors-ligne, import). Un carburant explicite n'est jamais écrasé (#585).
      fuelType: payload.fuelType ?? engineFuel,
      supplier: payload.supplier?.trim() || null,
      notes: payload.notes?.trim() || null,
    })
  }

  async deleteForBoat(user: User, boat: Boat, logId: number) {
    assertBoatInUserOrg(user, boat)

    const log = await BoatFuelLog.query().where('id', logId).where('boatId', boat.id).first()

    if (!log) throw new BoatFuelLogNotFoundError()
    await log.delete()
  }
}
