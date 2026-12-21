import vine from '@vinejs/vine'
import { ENGINE_FUELS } from '#shared/constants/boats/boat_form_options'
import { BOAT_CATEGORIES } from '#shared/types/boat_catalog'
import { COUNTRY_CODES } from '#shared/constants/countries'
import { ARMAMENT_ZONES } from '#shared/types/safety'

export const propulsionTypes = ['sailboat', 'motorboat', 'catamaran', 'rib', 'other'] as const
export const hullMaterials = ['fiberglass', 'aluminum', 'steel', 'wood', 'carbon', 'other'] as const

export const engineKinds = ['inboard', 'outboard', 'electric', 'hybrid', 'other'] as const
export const engineFuels = ENGINE_FUELS

export const sailTypes = [
  'main',
  'genoa',
  'jib',
  'spinnaker',
  'gennaker',
  'storm_jib',
  'other',
] as const
export const rigTypes = [
  'sloop',
  'cutter',
  'ketch',
  'yawl',
  'schooner',
  'cat_rig',
  'other',
] as const

export const navigationCategories = ['A', 'B', 'C', 'D'] as const
/**
 * Zone d'armement Division 240 (#582) — distance d'un abri déclarée par
 * l'utilisateur. Rien à voir avec `navigationCategories` (conception CE A–D).
 */
export const armamentZones = ARMAMENT_ZONES
export const safetyEquipmentTypes = [
  'life_jacket',
  'life_raft',
  'fire_extinguisher',
  'vhf_radio',
  'flare',
  'epirb',
  'first_aid_kit',
  'harness',
  'lifebuoy',
  'anchor',
  'bilge_pump',
  'compass',
  'ais',
  'gps',
  'radar',
  'other',
] as const
export const safetyEquipmentStatuses = ['ok', 'to_check', 'expired'] as const

export const createBoatValidator = vine.create({
  name: vine.string().trim().minLength(2).maxLength(120),
  registrationNumber: vine.string().trim().maxLength(64).nullable().optional(),
  propulsionType: vine.enum(propulsionTypes).nullable().optional(),
  type: vine.string().trim().maxLength(64).nullable().optional(),
  category: vine.enum(BOAT_CATEGORIES).nullable().optional(),

  manufacturedAt: vine.date().nullable().optional(),

  lengthM: vine.number().positive().nullable().optional(),
  beamM: vine.number().positive().nullable().optional(),
  draftM: vine.number().positive().nullable().optional(),
  // Voilier sans hauteur de mât : refusé ici, en erreur de champ. La garde de
  // `BoatHullService` seule finissait en 500 et perdait la saisie.
  mastHeightM: vine
    .number()
    .positive()
    .nullable()
    .optional()
    .requiredWhen('propulsionType', '=', 'sailboat'),

  hullMaterial: vine.enum(hullMaterials).nullable().optional(),
  yearBuilt: vine.number().withoutDecimals().range([1800, 2200]).nullable().optional(),
  manufacturer: vine.string().trim().maxLength(120).nullable().optional(),
  model: vine.string().trim().maxLength(120).nullable().optional(),

  homePort: vine.string().trim().maxLength(120).nullable().optional(),
  navigationCategory: vine.enum(navigationCategories).nullable().optional(),
  armamentZone: vine.enum(armamentZones).nullable().optional(),
  hullIdentificationNumber: vine.string().trim().maxLength(64).nullable().optional(),
  francisationNumber: vine.string().trim().maxLength(64).nullable().optional(),
  flagCountry: vine.enum(COUNTRY_CODES).nullable().optional(),
  maxPersons: vine.number().withoutDecimals().positive().nullable().optional(),

  mmsi: vine
    .string()
    .trim()
    .regex(/^\d{9}$/)
    .nullable()
    .optional(),
  imoNumber: vine.string().trim().maxLength(20).nullable().optional(),

  spotId: vine.number().withoutDecimals().positive().nullable().optional(),
})

/** Same hull-only schema as creation (no nested engines / sails / rig). */
export const updateBoatValidator = vine.create(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(120),
    registrationNumber: vine.string().trim().maxLength(64).nullable().optional(),
    propulsionType: vine.enum(propulsionTypes).nullable().optional(),
    type: vine.string().trim().maxLength(64).nullable().optional(),
    category: vine.enum(BOAT_CATEGORIES).nullable().optional(),

    manufacturedAt: vine.date().nullable().optional(),

    lengthM: vine.number().positive().nullable().optional(),
    beamM: vine.number().positive().nullable().optional(),
    draftM: vine.number().positive().nullable().optional(),
    // Voilier sans hauteur de mât : refusé ici, en erreur de champ. La garde de
    // `BoatHullService` seule finissait en 500 et perdait la saisie.
    mastHeightM: vine
      .number()
      .positive()
      .nullable()
      .optional()
      .requiredWhen('propulsionType', '=', 'sailboat'),

    hullMaterial: vine.enum(hullMaterials).nullable().optional(),
    yearBuilt: vine.number().withoutDecimals().range([1800, 2200]).nullable().optional(),
    manufacturer: vine.string().trim().maxLength(120).nullable().optional(),
    model: vine.string().trim().maxLength(120).nullable().optional(),

    homePort: vine.string().trim().maxLength(120).nullable().optional(),
    navigationCategory: vine.enum(navigationCategories).nullable().optional(),
    armamentZone: vine.enum(armamentZones).nullable().optional(),
    hullIdentificationNumber: vine.string().trim().maxLength(64).nullable().optional(),
    francisationNumber: vine.string().trim().maxLength(64).nullable().optional(),
    flagCountry: vine.enum(COUNTRY_CODES).nullable().optional(),
    maxPersons: vine.number().withoutDecimals().positive().nullable().optional(),

    mmsi: vine
      .string()
      .trim()
      .regex(/^\d{9}$/)
      .nullable()
      .optional(),
    imoNumber: vine.string().trim().maxLength(20).nullable().optional(),

    spotId: vine.number().withoutDecimals().positive().nullable().optional(),
  })
)

export const updateBoatPositionValidator = vine.create({
  latitude: vine.number().range([-90, 90]),
  longitude: vine.number().range([-180, 180]),
})
