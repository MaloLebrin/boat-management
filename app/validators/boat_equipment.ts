import vine from '@vinejs/vine'
import type { DateTime } from 'luxon'
import { engineFuels, engineKinds, rigTypes, sailTypes } from '#validators/boat'
import { ENGINE_FAMILIES } from '#shared/types/engine_catalog'
import { tagNames } from '#validators/tag'
import { SAIL_MATERIALS } from '#shared/types/boat'
import { PURCHASE_PRICE_MAX } from '#shared/constants/purchase_price'
import type { BoatEnginePayload, BoatRigPayload, BoatSailPayload } from '#shared/types/boat'

export const equipmentStatuses = [
  'operational',
  'in_maintenance',
  'out_of_service',
  'retired',
] as const
export type EquipmentStatus = (typeof equipmentStatuses)[number]

/**
 * Date d'un équipement, saisie dans un `<input type="date">`. Une date invalide
 * doit être refusée ici : la base la rejetterait par une erreur 500.
 */
export function equipmentDate() {
  return vine
    .date({ formats: ['YYYY-MM-DD'] })
    .nullable()
    .optional()
}

/** Statut d'un équipement créé sans statut (#1256) — même valeur que le défaut en base. */
export const DEFAULT_EQUIPMENT_STATUS: EquipmentStatus = 'operational'

const fuelChoices = [...engineFuels, '', '__none__'] as string[]

export const engineStrokeTypes = ['2_stroke', '4_stroke'] as const
export type EngineStrokeType = (typeof engineStrokeTypes)[number]

const strokeTypeChoices = [...engineStrokeTypes, '', '__none__'] as string[]

/**
 * Famille de motorisation (#574) — facultative : « je ne sais pas » est une
 * réponse valide, le moteur retombe alors sur la nomenclature générique.
 */
const familyChoices = [...ENGINE_FAMILIES, '', '__none__'] as string[]

/** `<id>` Signal K (#991) : un segment de chemin, sans point ni espace. */
const INSTRUMENT_KEY_PATTERN = /^[A-Za-z0-9_-]*$/
const INSTRUMENT_KEY_MAX_LENGTH = 40

const enginePayload = vine.object({
  kind: vine.enum(engineKinds),
  fuel: vine.string().trim().maxLength(32).in(fuelChoices).optional(),
  strokeType: vine.string().trim().in(strokeTypeChoices).optional(),
  family: vine.string().trim().in(familyChoices).optional(),
  brand: vine.string().trim().maxLength(120).optional(),
  model: vine.string().trim().maxLength(120).optional(),
  // Rattachement au catalogue moteur (#573), posé par la combobox du
  // formulaire. Volontairement une simple chaîne : le champ est masqué, une
  // valeur aberrante doit se neutraliser en `null` plutôt que faire échouer la
  // saisie — `brand` et `model` restent la source de vérité.
  engineModelId: vine.string().trim().optional(),
  serialNumber: vine.string().trim().maxLength(120).optional(),
  manufacturedAt: equipmentDate(),
  powerHp: vine.string().trim().optional(),
  installHours: vine.string().trim().optional(),
  instrumentKey: vine
    .string()
    .trim()
    .maxLength(INSTRUMENT_KEY_MAX_LENGTH)
    .regex(INSTRUMENT_KEY_PATTERN)
    .optional(),
  status: vine.enum(equipmentStatuses).optional(),
  // Tags (#1255) : absent = inchangés, vide (`null`) = retirés.
  tags: tagNames().nullable().optional(),
})

export const storeBoatEngineValidator = vine.create(enginePayload)

export const updateBoatEngineValidator = vine.create(enginePayload)

export type BoatEngineFormBody = {
  kind: string
  fuel?: string
  strokeType?: string
  family?: string
  brand?: string
  model?: string
  engineModelId?: string
  serialNumber?: string
  manufacturedAt?: DateTime | null
  powerHp?: string
  installHours?: string
  instrumentKey?: string
  status?: string
  tags?: string[] | null
}

/**
 * Matériau de voile (#578) — vocabulaire fermé, « je ne sais pas » est une
 * réponse valide (le select vide envoie une chaîne vide).
 */
const sailMaterialChoices = [...SAIL_MATERIALS, '', '__none__'] as string[]

/**
 * Champ vide → `null`. Le bodyparser ne convertit que `''` : sans cela,
 * `vine.number()` lirait une saisie faite d'espaces comme un prix de 0.
 */
function blankToNull(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? null : value
}

const sailPayload = vine.object({
  sailType: vine.enum(sailTypes),
  manufacturedAt: equipmentDate(),
  areaM2: vine.string().trim().optional(),
  material: vine.string().trim().in(sailMaterialChoices).optional(),
  reefPoints: vine.string().trim().optional(),
  status: vine.enum(equipmentStatuses).optional(),
  notes: vine.string().trim().maxLength(5000).optional(),
  // `null` (champ vidé) efface la valeur ; absent, il la laisse inchangée.
  purchasePrice: vine
    .number()
    .parse(blankToNull)
    .min(0)
    .max(PURCHASE_PRICE_MAX)
    .decimal([0, 2])
    .nullable()
    .optional(),
  purchasedAt: vine
    .date({ formats: ['YYYY-MM-DD'] })
    .parse(blankToNull)
    .nullable()
    .optional(),
  sailmaker: vine.string().trim().maxLength(160).optional(),
  // Rattachement au référentiel des voileries (#578), posé par la combobox du
  // formulaire. Volontairement une simple chaîne : le champ est masqué, une
  // valeur aberrante doit se neutraliser en `null` plutôt que faire échouer la
  // saisie — `sailmaker` reste la source de vérité.
  sailLoftId: vine.string().trim().optional(),
  // Tags (#1329) : absent = inchangés, vide (`null`) = retirés.
  tags: tagNames().nullable().optional(),
})

export const storeBoatSailValidator = vine.create(sailPayload)

export const updateBoatSailValidator = vine.create(sailPayload)

export type BoatSailFormBody = {
  sailType: string
  manufacturedAt?: DateTime | null
  areaM2?: string
  material?: string
  reefPoints?: string
  status?: string
  notes?: string
  purchasePrice?: number | null
  purchasedAt?: DateTime | null
  sailmaker?: string
  sailLoftId?: string
  tags?: string[] | null
}

const rigPayload = vine.object({
  rigType: vine.enum(rigTypes),
  manufacturedAt: equipmentDate(),
  mastCount: vine.string().trim().optional(),
  spreaders: vine.string().trim().optional(),
  status: vine.enum(equipmentStatuses).optional(),
  notes: vine.string().trim().maxLength(5000).optional(),
  // Tags (#1329) : absent = inchangés, vide (`null`) = retirés.
  tags: tagNames().nullable().optional(),
})

export const upsertBoatRigValidator = vine.create(rigPayload)

export const updateEquipmentStatusValidator = vine.create(
  vine.object({ status: vine.enum(equipmentStatuses) })
)

export const updateEquipmentNotesValidator = vine.create(
  vine.object({ notes: vine.string().trim().maxLength(5000).optional().nullable() })
)

export const incrementEngineHoursValidator = vine.create(
  vine.object({ hoursIncrement: vine.number().positive() })
)

/** Liaison d'un moteur à son calculateur (#1020) : `null` ou vide détache le moteur. */
export const updateEngineInstrumentKeyValidator = vine.create(
  vine.object({
    instrumentKey: vine
      .string()
      .trim()
      .maxLength(INSTRUMENT_KEY_MAX_LENGTH)
      .regex(INSTRUMENT_KEY_PATTERN)
      .optional()
      .nullable(),
  })
)

export type BoatRigFormBody = {
  rigType: string
  manufacturedAt?: DateTime | null
  mastCount?: string
  spreaders?: string
  status?: string
  notes?: string
  tags?: string[] | null
}

function parseOptionalPositiveFloat(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null
  const n = Number.parseFloat(raw)
  if (Number.isNaN(n) || n <= 0) return null
  return n
}

function parseOptionalNonNegativeInt(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null
  const n = Number.parseInt(raw, 10)
  if (!Number.isInteger(n) || n < 0) return null
  return n
}

/**
 * Identifiant de ligne du catalogue : entier strictement positif, `null` sinon.
 * Une valeur absente ou aberrante ne casse pas la saisie — le moteur reste
 * simplement non rattaché, ce qui est un état parfaitement valide.
 */
function parseOptionalId(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null
  const n = Number.parseInt(raw, 10)
  if (!Number.isInteger(n) || n <= 0) return null
  return n
}

function emptyToNull(s: string | undefined): string | null {
  if (s === undefined) return null
  const t = s.trim()
  return t === '' ? null : t
}

/**
 * Normalize validated form fields to service payload (HTML sends strings).
 *
 * Un `status` absent reste `undefined` (#1256) : le service met la valeur par
 * défaut à la création et laisse le statut inchangé à la modification.
 */
export function equipmentBodyToEnginePayload(body: BoatEngineFormBody): BoatEnginePayload {
  const fuel =
    body.fuel === undefined || body.fuel === '' || body.fuel === '__none__' ? null : body.fuel
  const strokeType =
    body.strokeType === undefined || body.strokeType === '' || body.strokeType === '__none__'
      ? null
      : (body.strokeType as EngineStrokeType)

  const family =
    body.family === undefined || body.family === '' || body.family === '__none__'
      ? null
      : body.family

  return {
    kind: body.kind,
    fuel,
    strokeType,
    family,
    brand: emptyToNull(body.brand),
    model: emptyToNull(body.model),
    engineModelId: parseOptionalId(body.engineModelId),
    serialNumber: emptyToNull(body.serialNumber),
    manufacturedAt: body.manufacturedAt ?? null,
    powerHp: parseOptionalPositiveFloat(body.powerHp),
    installHours: parseOptionalNonNegativeInt(body.installHours),
    instrumentKey: emptyToNull(body.instrumentKey),
    status: body.status as EquipmentStatus | undefined,
  }
}

export function equipmentBodyToSailPayload(body: BoatSailFormBody): BoatSailPayload {
  const material =
    body.material === undefined || body.material === '' || body.material === '__none__'
      ? null
      : body.material

  return {
    sailType: body.sailType,
    manufacturedAt: body.manufacturedAt ?? null,
    areaM2: parseOptionalPositiveFloat(body.areaM2),
    material,
    reefPoints: parseOptionalNonNegativeInt(body.reefPoints),
    status: body.status as EquipmentStatus | undefined,
    notes: emptyToNull(body.notes),
    purchasePrice: body.purchasePrice,
    purchasedAt: body.purchasedAt,
    sailmaker: emptyToNull(body.sailmaker),
    sailLoftId: parseOptionalId(body.sailLoftId),
  }
}

export function equipmentBodyToRigPayload(body: BoatRigFormBody): BoatRigPayload {
  return {
    rigType: body.rigType,
    manufacturedAt: body.manufacturedAt ?? null,
    mastCount: parseOptionalNonNegativeInt(body.mastCount),
    spreaders: parseOptionalNonNegativeInt(body.spreaders),
    status: body.status as EquipmentStatus | undefined,
    notes: emptyToNull(body.notes),
  }
}
