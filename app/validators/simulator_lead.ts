import vine from '@vinejs/vine'
import {
  SIMULATOR_BOAT_TYPES,
  SIMULATOR_WEAR_LEVELS,
  SIMULATOR_WINTERING_ZONES,
} from '#shared/types/simulator'

/** Plus grand entier d'une colonne `integer` PostgreSQL. */
const PG_INTEGER_MAX = 2_147_483_647

/**
 * Les totaux vont dans des colonnes `integer` (#1276) : `computeSimulatorCosts`
 * ne rend que des euros entiers. Une autre valeur est refusée ici, sinon
 * l'insert échoue en 500.
 */
const leadTotal = () => vine.number().withoutDecimals().range([0, PG_INTEGER_MAX])

export const simulatorLeadValidator = vine.create({
  email: vine.string().email().normalizeEmail(),
  boatType: vine.enum(SIMULATOR_BOAT_TYPES),
  lengthM: vine.number().range([2, 30]),
  hullWear: vine.enum(SIMULATOR_WEAR_LEVELS).nullable().optional(),
  engineWear: vine.enum(SIMULATOR_WEAR_LEVELS).nullable().optional(),
  safetyWear: vine.enum(SIMULATOR_WEAR_LEVELS).nullable().optional(),
  riggingWear: vine.enum(SIMULATOR_WEAR_LEVELS).nullable().optional(),
  winteringZone: vine.enum(SIMULATOR_WINTERING_ZONES).nullable().optional(),
  totalMin: leadTotal(),
  totalMax: leadTotal(),
  locale: vine.string().maxLength(10).optional(),
})
