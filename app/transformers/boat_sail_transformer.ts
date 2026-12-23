import type BoatSail from '#models/boat_sail'
import { decimalColumnToNumber } from '#shared/helpers/number_format'
import type { BoatComponentStatus, BoatSailFormRow } from '#shared/types/boat_show'

/** Voile préremplie dans le formulaire d'édition (`boats/sail_edit`). */
export function toBoatSailFormRow(sail: BoatSail): BoatSailFormRow {
  return {
    id: sail.id,
    sailType: sail.sailType,
    manufacturedAt: sail.manufacturedAt?.toISODate() ?? null,
    areaM2: sail.areaM2,
    material: sail.material,
    reefPoints: sail.reefPoints,
    status: sail.status as BoatComponentStatus,
    notes: sail.notes,
    sailmaker: sail.sailmaker,
    sailLoftId: sail.sailLoftId,
    purchasePrice: decimalColumnToNumber(sail.purchasePrice),
    purchasedAt: sail.purchasedAt?.toISODate() ?? null,
  }
}
