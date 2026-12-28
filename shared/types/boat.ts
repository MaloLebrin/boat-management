import type { DateTime } from 'luxon'
import type { BoatCategory } from '#shared/types/boat_catalog'
import type { ArmamentZone } from '#shared/types/safety'
import type { BoatStatus } from '#shared/types/boat_status'
import type { BatteryChemistry, TankType } from '#shared/constants/tanks'
import type { TagSummary } from '#shared/types/tag'
import type { NavigationCategory } from '#shared/constants/boats/boat_form_options'

export type BoatPositionSource = 'manual' | 'ais' | 'gps'

/**
 * Nature d'une ligne de `boat_position_history` (#722).
 *
 * - `berth` — un **séjour à quai** : `spotId`, ouvert à l'amarrage, clos au
 *   départ ou au déplacement ;
 * - `position` — un **point de position** : `latitude`/`longitude`, clos par le
 *   point suivant.
 *
 * Les deux cohabitent dans la même table et emploient la même convention de
 * ligne ouverte (`endedAt === null`) — la clôture ne balaie que les lignes de
 * sa propre nature.
 */
export type BoatPositionHistoryKind = 'berth' | 'position'

export type BoatPositionPayload = {
  latitude: number
  longitude: number
}

export type BoatHullPayload = {
  name: string
  registrationNumber?: string | null
  /** Champ texte libre historique — conservé en base, plus alimenté par l'UI (#571). */
  type?: string | null
  category?: BoatCategory | null

  propulsionType?: string | null
  lengthM?: number | null
  beamM?: number | null
  draftM?: number | null
  mastHeightM?: number | null
  hullMaterial?: string | null
  yearBuilt?: number | null
  manufacturer?: string | null
  model?: string | null

  homePort?: string | null
  /** Catégorie de conception CE (A–D). */
  navigationCategory?: string | null
  /** Zone d'armement Division 240 (#582) — distance d'un abri, ≠ catégorie CE. */
  armamentZone?: ArmamentZone | null
  hullIdentificationNumber?: string | null
  francisationNumber?: string | null
  flagCountry?: string | null
  maxPersons?: number | null

  mmsi?: string | null
  imoNumber?: string | null

  spotId?: number | null
}

export type BoatEnginePayload = {
  kind: string
  fuel?: string | null
  strokeType?: string | null
  /**
   * Famille de motorisation (#574) — moteur **et** transmission. `null` quand
   * l'utilisateur ne l'a pas précisée : le service la déduit alors en
   * best-effort de `kind`/`fuel`/`strokeType`.
   */
  family?: string | null
  brand?: string | null
  model?: string | null
  /** Ligne du catalogue moteur (#573), `null` pour une saisie hors catalogue. */
  engineModelId?: number | null
  serialNumber?: string | null
  manufacturedAt?: Date | string | DateTime | null
  powerHp?: number | null
  installHours?: number | null
  /**
   * `<id>` Signal K du moteur (`propulsion.<id>.runTime`, #991). `null` = pas
   * de synchronisation des heures par les instruments.
   */
  instrumentKey?: string | null
  status?: string | null
  /** Noms de tags (#1255) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

export type BoatSailPayload = {
  sailType: string
  manufacturedAt?: Date | string | DateTime | null
  areaM2?: number | null
  material?: string | null
  reefPoints?: number | null
  status?: string | null
  notes?: string | null
  /** À la modification, `undefined` laisse la valeur inchangée et `null` l'efface. */
  purchasePrice?: number | null
  /** Même règle que `purchasePrice`. */
  purchasedAt?: Date | string | DateTime | null
  /** Voilerie en texte libre (#578) — source de vérité, jamais contrainte par le catalogue. */
  sailmaker?: string | null
  /** Rattachement au référentiel `sail_lofts` (#578), facultatif. */
  sailLoftId?: number | null
  /** Noms de tags (#1329) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

export type BoatRigPayload = {
  rigType: string
  manufacturedAt?: Date | string | DateTime | null
  mastCount?: number | null
  spreaders?: number | null
  status?: string | null
  notes?: string | null
  /** Noms de tags (#1329) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

export const PART_WEAR_STATES = ['new', 'good', 'worn', 'to_replace', 'damaged'] as const
export type PartWearState = (typeof PART_WEAR_STATES)[number]

/**
 * Matériaux de voile (#578) — vocabulaire fermé qui remplace le texte libre de
 * `boat_sails.material`. Les valeurs déjà en base sont normalisées par
 * migration best-effort ; une valeur non mappable devient `other` et la saisie
 * d'origine est recopiée dans `notes` (aucune information perdue).
 */
export const SAIL_MATERIALS = [
  'dacron',
  'laminate',
  'hydranet',
  'membrane',
  'nylon_spi',
  'cuben',
  'other',
] as const
export type SailMaterial = (typeof SAIL_MATERIALS)[number]

export function isSailMaterial(value: unknown): value is SailMaterial {
  return typeof value === 'string' && (SAIL_MATERIALS as readonly string[]).includes(value)
}

export type BoatEnginePartPayload = {
  designation: string
  reference?: string | null
  stock?: number | null
  /** Seuil d'alerte (#947) : en mise à jour, `undefined` = inchangé, `null` = effacé. */
  minStockAlert?: number | null
  supplier?: string | null
  notes?: string | null
  wearState?: PartWearState | null
  purchasePrice?: number | null
  purchasedAt?: Date | string | DateTime | null
  /** Article du stock central (#892) : `undefined` = inchangé, `null` = délier. */
  inventoryItemId?: number | null
  /** Noms de tags (#1255) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

export type LowStockPartRow = {
  id: number
  designation: string
  reference: string | null
  stock: number | null
  minStockAlert: number | null
  supplier: string | null
  wearState: string | null
}

export type BoatSafetyEquipmentPayload = {
  equipmentType: string
  quantity?: number | null
  expiryDate?: Date | string | DateTime | null
  status?: string | null
  notes?: string | null
  /** À la modification, `undefined` laisse la valeur inchangée et `null` l'efface. */
  purchasePrice?: number | null
  /** Même règle que `purchasePrice`. */
  purchasedAt?: Date | string | DateTime | null
  /** Noms de tags (#1329) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

/**
 * Catégories d'équipement générique (#577). Les trois dernières (`energy`,
 * `comfort`, `plumbing`) étendent les quatre historiques — les valeurs déjà en
 * base restent toutes valides, il n'y a pas de backfill.
 *
 * `other` (#893) est la catégorie fourre-tout de la tuile « Autre » de la
 * modale d'ajout : ce qui n'entre dans aucune case (annexe, outillage…). Elle
 * n'a pas de marques dédiées au catalogue — la saisie libre suffit.
 */
export const GENERIC_EQUIPMENT_CATEGORIES = [
  'navigation',
  'electrical',
  'anchoring',
  'deck',
  'energy',
  'comfort',
  'plumbing',
  'other',
] as const
export type GenericEquipmentCategory = (typeof GENERIC_EQUIPMENT_CATEGORIES)[number]

export function isGenericEquipmentCategory(value: unknown): value is GenericEquipmentCategory {
  return (
    typeof value === 'string' && (GENERIC_EQUIPMENT_CATEGORIES as readonly string[]).includes(value)
  )
}

export type BoatGenericEquipmentPayload = {
  category: GenericEquipmentCategory
  name: string
  brand?: string | null
  model?: string | null
  /**
   * Rattachement au catalogue d'équipements (#577), facultatif : `brand` et
   * `model` restent la source de vérité et le repli texte libre.
   */
  equipmentModelId?: number | null
  quantity?: number | null
  status?: string | null
  notes?: string | null
  /** À la modification, `undefined` laisse la valeur inchangée et `null` l'efface. */
  purchasePrice?: number | null
  /** Même règle que `purchasePrice`. */
  purchasedAt?: Date | string | DateTime | null
  /** Noms de tags (#1329) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

export type BoatSerializedRow = {
  id: number | string
  name: string
  registrationNumber: string | null
  category: string | null
  propulsionType: string | null
  status: string
  deletedAt: string | null
  updatedAt: string | null
}

export type BoatListSort = 'recent' | 'name'
export type BoatListDirection = 'asc' | 'desc'

export type BoatListQuery = {
  q?: string
  category?: string
  /**
   * Statut de disponibilité (#870). Vide = flotte active (tout sauf `sold`) :
   * un bateau vendu ne réapparaît que filtré explicitement.
   */
  status?: string
  propulsionType?: string
  hasEngine?: boolean
  hasSails?: boolean
  hasRig?: boolean
  sort?: BoatListSort
  direction?: BoatListDirection
  page?: number
  perPage?: number
  /** Corbeille (#858). Réservé à `boats.delete` — le contrôleur ignore le flag sinon. */
  trashed?: boolean
}

export type BoatListItem = {
  id: number
  name: string
  registrationNumber: string | null
  category: BoatCategory | null
  propulsionType: string | null
  status: BoatStatus
  updatedAt: string | null
  /** Date ISO de purge physique, présente en corbeille (#858). */
  purgeAt: string | null
  maintenance: {
    urgentCount: number
    upcomingCount: number
    nextDueAt: string | null
  }
}

/** Fiche bateau restreinte affichée dans le portail self-service propriétaire. */
export type BoatOwnerBoatSummary = {
  id: number
  name: string
  registrationNumber: string | null
  type: string | null
  manufacturer: string | null
  model: string | null
  lengthM: number | null
  homePort: string | null
}

/** Batterie d'un bateau (#1037). `instrumentKey` = `<id>` de `electrical.batteries.<id>.*`. */
export interface BoatBatteryPayload {
  name: string
  chemistry?: BatteryChemistry | null
  capacityAh?: number | null
  nominalVoltage?: number | null
  /** Seuil de tension basse, en volts : crée/maintient la règle d'alerte liée. */
  lowVoltageV?: number | null
  instrumentKey?: string | null
  /** Noms de tags (#1329) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

/** Cuve d'un bateau (#1037). `instrumentKey` = `<type>.<id>` de `tanks.<type>.<id>.*`. */
export interface BoatTankPayload {
  name: string
  type: TankType
  capacityL?: number | null
  /** Seuil de niveau bas, en pourcents (0–100) : crée/maintient la règle d'alerte liée. */
  lowLevelPct?: number | null
  instrumentKey?: string | null
  /** Noms de tags (#1329) : `undefined` = inchangés, liste vide = retirés. */
  tags?: string[]
}

export interface BoatBatteryRow {
  id: number
  name: string
  chemistry: BatteryChemistry | null
  capacityAh: number | null
  nominalVoltage: number | null
  lowVoltageV: number | null
  position: number
  instrumentKey: string | null
  /** Tags (#1329), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

export interface BoatTankRow {
  id: number
  name: string
  type: TankType
  capacityL: number | null
  lowLevelPct: number | null
  instrumentKey: string | null
  /** Tags (#1329), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

/**
 * Coque du bateau telle que la sert le formulaire d'édition (`boats/edit`,
 * #1062) : type de retour de `toEditForm`. Moteurs, voiles et gréement se
 * gèrent depuis la fiche, pas ici.
 */
export type BoatEditPayload = {
  id: number
  name: string
  registrationNumber: string | null
  category: BoatCategory | null
  propulsionType: string | null
  lengthM: number | null
  beamM: number | null
  draftM: number | null
  mastHeightM: number | null
  hullMaterial: string | null
  yearBuilt: number | null
  manufacturer: string | null
  model: string | null
  homePort: string | null
  navigationCategory: NavigationCategory | null
  armamentZone: ArmamentZone | null
  hullIdentificationNumber: string | null
  francisationNumber: string | null
  flagCountry: string | null
  maxPersons: number | null
  mmsi: string | null
  imoNumber: string | null
  spotId: number | null
}
