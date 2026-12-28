import type { InventoryUnit } from '#shared/types/inventory'
import type { InstrumentMappingProposal } from '#shared/types/instruments'
import type { BoatPositionHistoryKind, GenericEquipmentCategory } from '#shared/types/boat'
import type { BoatPricingRow } from '#shared/types/boat_pricing'
import type { BoatCategory } from '#shared/types/boat_catalog'
import type { TagSummary } from '#shared/types/tag'
import type { SafetyComplianceReport } from '#shared/types/safety'
import type { EquipmentActionType, EquipmentReferenceType } from '#shared/types/equipment_action'
import type { MaintenanceTaskWorkOrder, SheetType } from '#shared/types/maintenance'

/**
 * Contrat de props de la fiche bateau (`inertia/pages/boats/show.vue`) et de
 * ses fiches d'équipement (#1062).
 *
 * `app/transformers/boat_transformer.ts` déclare ces types en retour : un champ
 * renommé ou oublié d'un côté casse `pnpm typecheck` de l'autre. Les `.vue`
 * n'étant pas lus par `tsc -b`, c'est ce fichier — et non `pages.d.ts` — qui
 * tient le contrat entre le serveur et la page.
 */

export type BoatShowMappingProposals = {
  proposals: InstrumentMappingProposal[]
}

/**
 * Intention de création demandée depuis l'en-tête de la fiche bateau (#358, #365).
 * Consommée au montage de l'onglet cible, puis remise à `null`.
 */
export type BoatCreateIntent = 'event' | 'task' | 'navigationLog' | 'equipment' | 'incident' | null

/** Seed data to open the equipment-action modal pre-filled from a card (#313). */
export type EquipmentActionPrefill = {
  label: string
  actionType: EquipmentActionType
  /** Absents pour une action levée depuis un incident sans équipement (#815). */
  equipmentType?: EquipmentReferenceType
  equipmentId?: number
  /** Incident d'origine (#815), envoyé en champ caché par la modale. */
  boatIncidentId?: number
}

/**
 * Cycle de vie d'un moteur, d'une voile ou d'un gréement. La colonne est un
 * texte contraint côté base : le modèle Lucid la type `string`.
 */
export type BoatComponentStatus = 'operational' | 'in_maintenance' | 'out_of_service' | 'retired'

/**
 * Équipement servi à la fiche bateau, qui préremplit aussi le formulaire
 * d'édition. Un champ que le formulaire renvoie doit y figurer : sinon il
 * s'affiche vide, et l'enregistrement efface la valeur en base.
 */
export type BoatShowSafetyEquipment = {
  id: number
  equipmentType: string
  quantity: number | null
  expiryDate: string | null
  status: 'ok' | 'to_check' | 'expired'
  notes: string | null
  purchasePrice: number | null
  purchasedAt: string | null
  /** Tags (#1329), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

/** Même règle que `BoatShowSafetyEquipment` pour les champs du formulaire. */
export type BoatShowGenericEquipment = {
  id: number
  category: GenericEquipmentCategory
  name: string
  brand: string | null
  model: string | null
  /** Rattachement au catalogue d'équipements (#577), facultatif. */
  equipmentModelId: number | null
  quantity: number | null
  status: 'ok' | 'to_check' | 'to_replace'
  notes: string | null
  purchasePrice: number | null
  purchasedAt: string | null
  /** Tags (#1329), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

export type MediaRow = {
  id: number
  kind: 'photo' | 'document'
  secureUrl: string
  originalFilename: string
  format: string
  bytes: number
  width: number | null
  height: number | null
  position: number
  caption: string | null
}

export type BoatShowEnginePart = {
  id: number
  designation: string
  reference: string | null
  stock: number | null
  /** Seuil d'alerte de stock (#947). Absent hors de la fiche moteur. */
  minStockAlert?: number | null
  supplier: string | null
  notes: string | null
  wearState: 'new' | 'good' | 'worn' | 'to_replace' | 'damaged' | null
  documents: MediaRow[]
  photos: MediaRow[]
  purchasePrice: number | null
  purchasedAt: string | null
  /**
   * Article du stock central relié (#892) : sa quantité remplace le `stock`
   * local tant que la pièce y est reliée. Absent hors de la fiche moteur.
   */
  inventoryItem?: {
    id: number
    name: string
    quantity: number
    minQuantity: number | null
    unit: InventoryUnit
  } | null
  /** Tags de la pièce (#1255), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

export type BoatShowEngine = {
  id: number
  kind: string
  fuel: string | null
  strokeType: '2_stroke' | '4_stroke' | null
  /** Famille de motorisation (#574), `null` tant qu'elle n'est pas précisée. */
  family: string | null
  brand: string | null
  model: string | null
  serialNumber: string | null
  manufacturedAt: string | null
  powerHp: number | null
  hours: number | null
  installHours: number | null
  /** `<id>` Signal K (#991) : les heures sont alors tenues par les instruments. */
  instrumentKey?: string | null
  status: BoatComponentStatus
  notes: string | null
  documents: MediaRow[]
  photos: MediaRow[]
  parts: BoatShowEnginePart[]
  /** Tags du moteur (#1255), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

/**
 * Moteur tel que la fiche bateau le reçoit dans `boat.engines` : l'identité et
 * les compteurs, sans pièces ni médias — ceux-là ne sont servis que par la
 * fiche moteur (`BoatShowEngine`). `instrumentKey` y est toujours présent.
 */
export type BoatShowEngineSummary = Pick<
  BoatShowEngine,
  | 'id'
  | 'kind'
  | 'fuel'
  | 'strokeType'
  | 'family'
  | 'brand'
  | 'model'
  | 'serialNumber'
  | 'manufacturedAt'
  | 'powerHp'
  | 'hours'
  | 'status'
  | 'tags'
> & {
  instrumentKey: string | null
}

export type BoatShowSail = {
  id: number
  sailType: string
  manufacturedAt: string | null
  areaM2: number | null
  material: string | null
  reefPoints: number | null
  status: BoatComponentStatus
  /** Voilerie en texte libre (#578) — source de vérité, saisie hors référentiel comprise. */
  sailmaker: string | null
  /** Rattachement facultatif au référentiel `sail_lofts` (#578). */
  sailLoftId: number | null
  /** Tags (#1329), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

export type BoatShowRig = {
  id: number
  rigType: string
  manufacturedAt: string | null
  mastCount: number | null
  spreaders: number | null
  status: BoatComponentStatus
  /** Tags (#1329), triés par nom ; vide quand le flag `tags` est coupé. */
  tags: TagSummary[]
}

/** Props of the equipment detail pages (`*_show.vue`), which expose a photo gallery. */
export type BoatSailDetail = BoatShowSail & {
  notes: string | null
  photos: MediaRow[]
}

/**
 * Voile servie au formulaire d'édition (`boats/sail_edit`). Un champ que le
 * formulaire renvoie doit y figurer : sinon il s'affiche vide, et
 * l'enregistrement efface la valeur en base.
 */
export type BoatSailFormRow = BoatShowSail & {
  notes: string | null
  purchasePrice: number | null
  purchasedAt: string | null
}

export type BoatRigDetail = BoatShowRig & {
  notes: string | null
  photos: MediaRow[]
}

export type BoatGenericEquipmentDetail = BoatShowGenericEquipment & {
  photos: MediaRow[]
}

export type BoatSafetyEquipmentDetail = BoatShowSafetyEquipment & {
  photos: MediaRow[]
}

export type BoatPositionHistoryRow = {
  id: number
  /** Séjour à quai (`berth`) ou point de position (`position`) — #722. */
  kind: BoatPositionHistoryKind
  spotId: number | null
  spotName: string | null
  pontoonName: string | null
  mouillageNom: string | null
  portName: string | null
  latitude: number | null
  longitude: number | null
  source: 'manual' | 'ais' | 'gps'
  startedAt: string
  endedAt: string | null
}

/** Place (ponton ou mouillage) occupée par le bateau. */
export type BoatShowSpot = {
  id: number
  name: string
  pontoonId: number | null
  pontoonName: string | null
  mouillageId: number | null
  mouillageNom: string | null
  portName: string | null
}

export type BoatShowDetail = {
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
  navigationCategory: string | null
  armamentZone: string | null
  hullIdentificationNumber: string | null
  francisationNumber: string | null
  flagCountry: string | null
  maxPersons: number | null
  mmsi: string | null
  imoNumber: string | null
  spotId: number | null
  spot: BoatShowSpot | null
  positionHistory: BoatPositionHistoryRow[]
  engines: BoatShowEngineSummary[]
  sails: BoatShowSail[]
  rig: BoatShowRig | null
  media: MediaRow[]
  safetyEquipment: BoatShowSafetyEquipment[]
  genericEquipment: BoatShowGenericEquipment[]
}

export type MaintenancePartRow = {
  id: number
  name: string
  quantity: number | null
  notes: string | null
}

/**
 * Intervention d'entretien telle que la fiche bateau la reçoit (prop différée
 * `maintenanceEvents`). Distincte de `MaintenanceEventRow`
 * (`#shared/types/maintenance`), la ligne de l'historique flotte qui porte en
 * plus le bateau et les coûts.
 */
export type BoatMaintenanceEventRow = {
  id: number
  subject: string
  title: string
  notes: string | null
  performedAt: string
  engineCaption: string | null
  sailCaption: string | null
  boatEngineId: number | null
  boatSailId: number | null
  boatRigId: number | null
  parts: MaintenancePartRow[]
}

/** Ordre de travail (#868) partiel : absent sur les lignes qui ne l'exposent pas. */
export type MaintenanceTaskRow = Partial<MaintenanceTaskWorkOrder> & {
  id: number
  subject: string
  title: string
  notes: string | null
  status: 'open' | 'done'
  dueAt: string | null
  dueEngineHours: number | null
  boatEngineId: number | null
  boatSailId: number | null
  boatRigId: number | null
  boatSafetyEquipmentId: number | null
  boatGenericEquipmentId: number | null
  recurrenceIntervalMonths: number | null
  recurrenceIntervalEngineHours: number | null
  /** Nombre de reports de l'échéance (#867). Absent sur les lignes qui ne l'exposent pas. */
  postponedCount?: number
  /** Incident à l'origine de la tâche (#815), `null` sinon. */
  boatIncidentId: number | null
}

export type MaintenanceSheetItemRow = {
  id: number
  label: string
  isDone: boolean
  notes: string | null
  position: number
  /** ISO — renvoyé en `_expectedUpdatedAt` au rejeu hors-ligne (#490). */
  updatedAt: string | null
}

export type MaintenanceSheetRow = {
  id: number
  type: SheetType
  title: string
  status: 'in_progress' | 'completed'
  performedAt: string
  notes: string | null
  items: MaintenanceSheetItemRow[]
}

/**
 * Squelette de la fiche bateau : les props rendues avant les données d'onglet
 * (différées, #463). Type de retour de `toShowShellProps`.
 */
export type BoatShowShellProps = {
  boat: BoatShowDetail
  canManageMaintenance: boolean
  canManageEquipment: boolean
  canManageDocuments: boolean
  canExport: boolean
  pricing: BoatPricingRow | null
  pricingEnabled: boolean
  canManagePricing: boolean
  canManageEquipmentActions: boolean
  canDeleteEquipmentActions: boolean
  positionHistory: BoatPositionHistoryRow[]
  latestGpsPosition: BoatPositionHistoryRow | null
  canCreateIncidents: boolean
  canEditIncidents: boolean
  canDeleteIncidents: boolean
  canCreateFuelLogs: boolean
  canDeleteFuelLogs: boolean
  canCreateNavigationLogs: boolean
  canUpdateNavigationLogs: boolean
  canDeleteNavigationLogs: boolean
  homePortId: number | null
  initialTab: string | null
  safetyCompliance: SafetyComplianceReport
}

export type MaintenanceLogPdfProps = {
  canExport: boolean
}
