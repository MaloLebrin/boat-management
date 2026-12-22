import type { DateTime } from 'luxon'
import type { MaintenanceSubject } from '#shared/constants/maintenance/maintenance_subjects'
import type { EquipmentReferenceType } from '#shared/constants/equipment_action'
import type { GenericEquipmentCategory } from '#shared/types/boat'
import type { OwnerApprovalStatus } from '#shared/types/owner_portal'

/** Alias historique de `MaintenanceSubject` — même vocabulaire, une seule source. */
export type MaintenanceTaskSubject = MaintenanceSubject

/**
 * Codes d'erreur de `BoatMaintenanceValidationError` (#1187). Chacun est
 * flashé tel quel sous `flash.maintenance.<code>` : un code ajouté ici doit
 * avoir sa clé dans les deux locales (`tests/unit/exceptions/maintenance_flash_keys.spec.ts`).
 */
export const BOAT_MAINTENANCE_VALIDATION_ERROR_CODES = [
  'invalidBoat',
  'safetyEquipmentNotBelongs',
  'engineNotBelongs',
  'engineCaptionRequired',
  'sailNotBelongs',
  'sailCaptionRequired',
  'rigIdRequired',
  'rigNotBelongs',
  'invalidSubject',
  'partQtyInvalid',
] as const

export type BoatMaintenanceValidationErrorCode =
  (typeof BOAT_MAINTENANCE_VALIDATION_ERROR_CODES)[number]

export type MaintenancePartInput = {
  name?: string | null
  quantity?: string | null
  notes?: string | null
  enginePartId?: number | null
  unitPrice?: string | null
}

export type CreateMaintenancePayload = {
  subject: MaintenanceSubject
  boatEngineId?: number | null
  boatSailId?: number | null
  boatRigId?: number | null
  boatSafetyEquipmentId?: number | null
  engineCaption?: string | null
  sailCaption?: string | null
  performedAt: Date | string | DateTime
  title: string
  notes?: string | null
  parts?: Array<MaintenancePartInput>
}

export type MaintenanceEventPartRow = {
  id: number
  name: string
  quantity: number | null
  unitPrice: number | null
  totalCost: number | null
  enginePartId: number | null
}

export type MaintenanceEventRow = {
  id: number
  boatId: number
  boatName: string
  subject: string
  title: string
  notes: string | null
  performedAt: string
  engineCaption: string | null
  sailCaption: string | null
  boatEngineId: number | null
  boatSailId: number | null
  boatRigId: number | null
  boatSafetyEquipmentId: number | null
  parts: MaintenanceEventPartRow[]
  totalCost: number | null
}

/**
 * Événement d'entretien tel que le voit un **propriétaire de bateau** (#781).
 *
 * Volontairement plus pauvre que `MaintenanceEventRow` : `boat_owner` est le
 * rôle le moins privilégié du produit, souvent externe à l'organisation qui
 * exploite la flotte. Cette liste est donc la liste des champs que la page
 * `inertia/pages/owner/boats/show.vue` consomme réellement — pas une copie des
 * colonnes de `boat_maintenance_events`.
 *
 * En particulier, les pièces (`parts`) n'y figurent pas : leur `unitPrice` est
 * le prix d'achat côté exploitant, et c'est exactement le genre de colonne
 * qu'on ne veut pas voir partir chez le propriétaire.
 */
export type BoatOwnerMaintenanceEventRow = {
  id: number
  title: string
  subject: string
  notes: string | null
  performedAt: string
  engineCaption: string | null
  sailCaption: string | null
}

export type MaintenanceHistorySort = 'recent' | 'oldest'

export type MaintenanceHistoryFilters = {
  q: string
  subject: MaintenanceTaskSubject | ''
  boatId: number | null
  dateFrom: string
  dateTo: string
  sort: MaintenanceHistorySort
  page: number
  perPage: number
}

export type MaintenanceHistoryStats = {
  totalEvents: number
  totalParts: number
  totalBoats: number
  totalCost: number | null
}

export type MaintenanceBoatOption = { id: number; name: string }

export type MaintenanceHistoryPaginated = {
  data: MaintenanceEventRow[]
  meta: { total: number; perPage: number; currentPage: number; lastPage: number }
}

/**
 * Champs d'ordre de travail (#868), communs à la création et à la
 * modification. `assigneeId` : un membre de l'organisation dont le rôle peut
 * modifier la maintenance ; `providerName` : prestataire externe en texte
 * libre. Coût en devise de l'organisation, durée en minutes.
 */
export interface MaintenanceWorkOrderFields {
  assigneeId?: number | null
  providerName?: string | null
  estimatedCost?: number | null
  estimatedDurationMinutes?: number | null
}

/** Membre à qui une tâche peut être confiée (#868). */
export interface MaintenanceAssigneeOption {
  id: number
  fullName: string
}

/**
 * Ordre de travail d'une tâche tel qu'affiché (#868). Coûts en nombre (les
 * colonnes `decimal` sont lues en chaîne côté base), `null` quand non saisis.
 */
export interface MaintenanceTaskWorkOrder {
  assignee: MaintenanceAssigneeOption | null
  providerName: string | null
  estimatedCost: number | null
  actualCost: number | null
  estimatedDurationMinutes: number | null
  actualDurationMinutes: number | null
  /** Née d'une demande du propriétaire depuis son portail (#890). */
  requestedByOwner: boolean
  /** Accord du propriétaire sur le coût prévu (#890), `null` si non soumis. */
  ownerApproval: OwnerApprovalStatus | null
}

export type CreateMaintenanceTaskPayload = MaintenanceWorkOrderFields & {
  /** Absent : déduit de l'équipement visé, sinon `'boat'`. */
  subject?: MaintenanceTaskSubject | null
  title: string
  notes?: string | null
  boatEngineId?: number | null
  boatSailId?: number | null
  boatRigId?: number | null
  boatSafetyEquipmentId?: number | null
  boatGenericEquipmentId?: number | null
  dueAt?: Date | string | DateTime | null
  recurrenceIntervalMonths?: number | null
  dueEngineHours?: number | null
  recurrenceIntervalEngineHours?: number | null
  /** Incident à l'origine de la tâche (#815) — doit appartenir au bateau. */
  boatIncidentId?: number | null
}

/** Équipement visé par une tâche — au plus un par tâche. */
export interface TaskEquipmentRef {
  type: EquipmentReferenceType
  id: number
}

/**
 * Équipements d'un bateau proposés dans le formulaire de tâche. `BoatShowDetail`
 * y est structurellement compatible : la fiche bateau le passe tel quel.
 */
export interface TaskEquipmentSource {
  engines: Array<{
    id: number
    kind: string
    fuel: string | null
    /** Cycle moteur saisi (2T / 4T), `null` si non renseigné. */
    strokeType: string | null
    /** Famille de motorisation (#574), `null` tant qu'elle n'est pas précisée. */
    family: string | null
    brand: string | null
    model: string | null
    serialNumber: string | null
    hours: number | null
  }>
  sails: Array<{ id: number; sailType: string; areaM2: number | null }>
  rig: { id: number } | null
  safetyEquipment: Array<{ id: number; equipmentType: string }>
  genericEquipment: Array<{ id: number; name: string; category: GenericEquipmentCategory }>
}

/**
 * Équipements du bateau choisi dans l'ajout rapide du dashboard, chargés par
 * rechargement partiel. `boatId: null` quand aucun bateau (valide) n'est choisi —
 * jamais `null` au niveau racine (#478).
 */
export interface BoatTaskEquipment {
  boatId: number | null
  equipment: TaskEquipmentSource
}

/** Droits sur les tâches, calculés via `MaintenancePolicy` pour la page courante. */
export interface MaintenanceTaskPermissions {
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

/** Pré-remplissage du formulaire de tâche depuis un point d'entrée équipement. */
export interface TaskFormPrefill {
  subject?: MaintenanceTaskSubject
  equipment?: TaskEquipmentRef
  title?: string
  /** Incident d'origine (#815), envoyé en champ caché par le formulaire. */
  boatIncidentId?: number
}

/**
 * Modification d'une tâche planifiée (#867). Clé absente = champ inchangé,
 * `null` = champ vidé. Le sujet et l'équipement visé ne se modifient pas :
 * changer de cible, c'est une autre tâche.
 */
export type UpdateMaintenanceTaskPayload = MaintenanceWorkOrderFields & {
  title?: string
  notes?: string | null
  dueAt?: Date | string | DateTime | null
  recurrenceIntervalMonths?: number | null
  dueEngineHours?: number | null
  recurrenceIntervalEngineHours?: number | null
}

export type MaintenanceTaskEditableField = keyof UpdateMaintenanceTaskPayload

/**
 * Ce qu'une modification a réellement changé. `postponed` : l'échéance (date ou
 * heures moteur) a reculé — le compteur `postponedCount` a été incrémenté.
 * `assigneeChanged` : la tâche a changé de mains (#868), y compris vers
 * personne — l'appelant journalise et notifie le nouvel assigné.
 */
export interface MaintenanceTaskUpdateOutcome {
  changedFields: MaintenanceTaskEditableField[]
  postponed: boolean
  assigneeChanged: boolean
}

export type MarkTaskDonePayload = {
  doneAt?: Date | string | DateTime
  doneEngineHours?: number | null
  /** Réalisé (#868) : reporté sur la tâche close, face au prévu. */
  actualCost?: number | null
  actualDurationMinutes?: number | null
}

export type BoatMaintenanceBadge = {
  urgentCount: number
  upcomingCount: number
  nextDueAt: string | null
}

/**
 * Types de fiches de maintenance guidées (#583). Les cinq premiers sont
 * historiques ; `moteur_saison`, `carenage`, `catamaran` et `semi_rigide`
 * étendent le corpus au-delà du voilier. L'ordre est celui d'affichage.
 */
export const SHEET_TYPES = [
  'entretien',
  'montage',
  'hivernage',
  'dehivernage',
  'atelier',
  'moteur_saison',
  'carenage',
  'catamaran',
  'semi_rigide',
] as const

export type SheetType = (typeof SHEET_TYPES)[number]

/**
 * Item du corpus des fiches guidées (#583).
 *
 * `key` (`'hivernage.drain_engine'`…) est persistée en base
 * (`boat_maintenance_sheet_items.template_key`) et ne doit JAMAIS être
 * renommée ; on peut en insérer de nouvelles à n'importe quelle position —
 * même contrat que `part_key` (pièces) et `step_key` (diagnostic).
 */
export interface MaintenanceSheetTemplateItem {
  /** `'<type>.<slug>'` — stable à vie. */
  key: string
  /** `'maintenance.sheets.<type>.items.<slug>'` — présent dans les deux locales. */
  labelKey: string
}

export interface MaintenanceSheetTemplate {
  type: SheetType
  /** `'maintenance.sheets.<type>.label'` — libellé du type de fiche. */
  labelKey: string
  items: readonly MaintenanceSheetTemplateItem[]
}

/** Item résolu dans la locale de l'utilisateur, prêt à être copié en base. */
export type SheetTemplateItem = { templateKey: string; label: string; position: number }

export type CreateSheetPayload = {
  type: SheetType
  title: string
  performedAt: Date | DateTime
  notes: string | null
}

export type UpdateItemPayload = {
  isDone: boolean
  notes: string | null
  /** Détection de conflit au rejeu hors-ligne (#490) — absent pour une édition en ligne directe. */
  expectedUpdatedAt?: string
}

/** Snapshot renvoyé au client quand un PUT rejoué entre en conflit (#490). */
export interface ConflictSheetItemSnapshot {
  id: number
  updatedAt: string
  isDone: boolean
  notes: string | null
}

export type MaintenanceDateBadgeRow = { boatId: number | string; nextDueAt: string | null }

export type MaintenanceMaxDoneRow = { boatEngineId: number | string; maxDone: number | string }

export type MaintenanceBadgeOpts = {
  urgentWithinDays?: number
  urgentWithinEngineHours?: number
}

/**
 * Familles de moteur du catalogue d'opérations standard (#581).
 *
 * Repli assumé en attendant `ENGINE_FAMILIES` (#574) : la famille est dérivée
 * du couple `kind` / `fuel` déjà saisi sur `boat_engines`. Elle ne sert qu'à
 * écarter les opérations incohérentes (pas de bougies sur un diesel) — jamais
 * à restreindre la saisie libre.
 */
export const MAINTENANCE_ENGINE_FAMILIES = [
  'inboard_diesel',
  'inboard_petrol',
  'outboard_petrol',
  'outboard_diesel',
  'electric',
  'hybrid',
] as const

export type MaintenanceEngineFamily = (typeof MAINTENANCE_ENGINE_FAMILIES)[number]

/**
 * Opération de maintenance standard du catalogue (#581).
 *
 * `key` est un identifiant **stable à vie** : il préfixe la clé i18n, sert de
 * valeur d'option dans la combobox et pourra un jour être persisté
 * (`operation_key`) pour des statistiques par opération. On peut en insérer de
 * nouvelles à n'importe quelle position, jamais en renommer une.
 *
 * Les intervalles sont des **défauts indicatifs**, pas une prescription : ils
 * pré-remplissent un champ vide et le manuel constructeur reste la référence.
 */
export interface MaintenanceOperation {
  /** `'engine.oil_change'` — préfixé par le sujet, stable à vie. */
  key: string
  subject: MaintenanceSubject
  /** `'maintenance.operations.engine.oil_change.label'`. */
  labelKey: string
  /** Familles moteur concernées ; absent = toutes. */
  families?: readonly MaintenanceEngineFamily[]
  defaultIntervalMonths?: number
  defaultIntervalEngineHours?: number
  /** Précision affichée sous le libellé (« selon le manuel constructeur »…). */
  noteKey?: string
}
