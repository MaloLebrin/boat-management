import type { BudgetEntryCategory } from '#shared/types/budget'
import type { BooleanQuotaKey } from '#shared/types/plan'

/**
 * Types d'import acceptés par `/settings/import`. `maintenance` importe
 * l'historique d'entretien, `expenses` les dépenses libres du budget
 * (`boat_budget_entries`) — deux imports **rattachés à un bateau**. `boats`
 * (la flotte elle-même) et `clients` (CRM) sont des imports **de flotte**,
 * rattachés à l'organisation (#872). La colonne `pending_imports.type`
 * (varchar 32) discrimine les lignes en attente.
 */
export const CSV_IMPORT_TYPES = ['maintenance', 'expenses', 'boats', 'clients'] as const
export type CsvImportType = (typeof CSV_IMPORT_TYPES)[number]

/** Types dont les lignes s'écrivent sur **un** bateau choisi dans le formulaire. */
export const BOAT_SCOPED_IMPORT_TYPES = ['maintenance', 'expenses'] as const
export type BoatScopedImportType = (typeof BOAT_SCOPED_IMPORT_TYPES)[number]

export function isBoatScopedImportType(type: CsvImportType): type is BoatScopedImportType {
  return (BOAT_SCOPED_IMPORT_TYPES as readonly string[]).includes(type)
}

/**
 * Cible d'un import confirmé : l'organisation et le demandeur toujours, le
 * bateau pour les seuls types `BOAT_SCOPED_IMPORT_TYPES` (`null` sinon).
 */
export interface CsvImportTarget {
  organizationId: number
  userId: number
  boatId: number | null
}

/**
 * État d'un import en attente (#934) : `awaiting_confirmation` après le
 * `preview`, `queued` une fois confirmé au-delà de
 * `CSV_IMPORT_ASYNC_THRESHOLD` lignes et confié au job `ProcessCsvImport`,
 * `failed` si ce job échoue (#1365) — gardé `CSV_IMPORT_FAILED_RETENTION_DAYS`
 * jours pour que le support puisse le relancer.
 */
export const PENDING_IMPORT_STATUSES = ['awaiting_confirmation', 'queued', 'failed'] as const
export type PendingImportStatus = (typeof PENDING_IMPORT_STATUSES)[number]

/**
 * Raison de l'échec d'un import en arrière-plan (#1365) : un code, jamais le
 * message de l'erreur, qui peut citer une ligne du fichier.
 */
export const IMPORT_FAILURE_REASONS = [
  'requesterUnavailable',
  'requesterNotAllowed',
  'boatUnavailable',
  'planLimit',
  'featureDisabled',
  'conflict',
  'unexpected',
] as const
export type ImportFailureReason = (typeof IMPORT_FAILURE_REASONS)[number]

/**
 * Nouvelle attente d'import (#774) écrite par le `preview`
 * (`PendingImportService.replaceForUser`). `rows` a la forme que `type`
 * annonce.
 */
export interface PendingImportInput {
  userId: number
  /** Organisation contre laquelle l'aperçu a vérifié doublons et plafond. */
  organizationId: number
  /** `null` pour un import de flotte (`boats`, `clients`). */
  boatId: number | null
  type: CsvImportType
  rows: CsvImportRows
}

export interface ProcessCsvImportPayload {
  pendingImportId: number
  dedupKey: string
}

/**
 * Flag de `PlanQuotas` (quotas **effectifs**, modules compris) qui ouvre
 * chaque type d'import. Les types ne suivent pas le même palier :
 * l'historique d'entretien est une reprise de données réservée à Entreprise
 * (#715), les dépenses se chargent dès Pro, la flotte dès Starter (c'est
 * l'onboarding, #872) et les clients suivent le CRM (Entreprise ou module
 * `crm_invoicing`). `QuotaService` et l'écran `/settings/import` s'appuient
 * sur cette table — un type de plus s'ajoute ici, pas dans un `if`.
 */
export const CSV_IMPORT_PLAN_FLAGS = {
  maintenance: 'canImport',
  expenses: 'canImportExpenses',
  boats: 'canImportFleet',
  clients: 'canManageClients',
} as const satisfies Record<CsvImportType, BooleanQuotaKey>

export const MAINTENANCE_CSV_HEADERS = [
  'date',
  'title',
  'subject',
  'notes',
  'engine_caption',
  'sail_caption',
  'cost',
] as const

/**
 * En-têtes canoniques du type `expenses`. Contrairement à la maintenance, le
 * fichier peut les nommer autrement : `EXPENSE_HEADER_ALIASES`
 * (`shared/constants/csv_import.ts`) ramène « Libellé », « Montant »… à ces
 * clés.
 */
export const EXPENSE_CSV_HEADERS = ['date', 'label', 'amount', 'category', 'description'] as const
export type ExpenseCsvHeader = (typeof EXPENSE_CSV_HEADERS)[number]
export const EXPENSE_CSV_REQUIRED_HEADERS: readonly ExpenseCsvHeader[] = ['date', 'label', 'amount']

/**
 * En-têtes canoniques du type `boats` (#872), alias FR/EN dans
 * `BOAT_HEADER_ALIASES`. Seul le nom est requis.
 */
export const BOAT_CSV_HEADERS = [
  'name',
  'manufacturer',
  'model',
  'year_built',
  'length_m',
  'registration_number',
  'hull_identification_number',
  'home_port',
] as const
export type BoatCsvHeader = (typeof BOAT_CSV_HEADERS)[number]
export const BOAT_CSV_REQUIRED_HEADERS: readonly BoatCsvHeader[] = ['name']

/**
 * En-têtes canoniques du type `clients` (#872). `gdpr_consent` porte le
 * consentement RGPD **explicite** : seule une valeur affirmative (`oui`,
 * `yes`, `1`…) horodate le consentement — une colonne absente ou vide n'en
 * vaut pas un.
 */
export const CLIENT_CSV_HEADERS = [
  'first_name',
  'last_name',
  'email',
  'phone',
  'address',
  'notes',
  'gdpr_consent',
] as const
export type ClientCsvHeader = (typeof CLIENT_CSV_HEADERS)[number]
export const CLIENT_CSV_REQUIRED_HEADERS: readonly ClientCsvHeader[] = ['first_name', 'last_name']

/** Colonnes canoniques de chaque type, dans l'ordre du modèle téléchargeable. */
export const CSV_IMPORT_HEADERS: Record<CsvImportType, readonly string[]> = {
  maintenance: MAINTENANCE_CSV_HEADERS,
  expenses: EXPENSE_CSV_HEADERS,
  boats: BOAT_CSV_HEADERS,
  clients: CLIENT_CSV_HEADERS,
}

/** Colonnes requises de chaque type. */
export const CSV_IMPORT_REQUIRED_HEADERS: Record<CsvImportType, readonly string[]> = {
  maintenance: ['date', 'title', 'subject'],
  expenses: EXPENSE_CSV_REQUIRED_HEADERS,
  boats: BOAT_CSV_REQUIRED_HEADERS,
  clients: CLIENT_CSV_REQUIRED_HEADERS,
}

/**
 * Sortie commune des lecteurs CSV et xlsx : en-têtes en minuscules, cellules
 * en texte. Tout ce qui suit (validation, aperçu, doublons) ignore le format
 * d'origine.
 */
/** Enregistrement brut d'un CSV : cellules, ligne de départ, blanc ou non. */
export interface CsvRecord {
  cells: string[]
  line: number
  blank: boolean
}

export interface ParsedTable {
  headers: string[]
  rows: string[][]
  /**
   * Numéro de ligne, dans le fichier, de chaque entrée de `rows` (en-têtes en
   * ligne 1). Les lignes vides sont sautées par le parseur : sans ce relevé,
   * l'aperçu décalerait ses numéros. Absent, la position fait foi.
   */
  lines?: number[]
}

export interface CsvRowError {
  column: string
  message: string
}

export interface CsvRowErrorKey {
  column: string
  key: string
  params?: Record<string, string>
}

/**
 * `duplicate` : la ligne existe déjà sur ce bateau (ou plus haut dans le même
 * fichier). Elle n'est ni en erreur ni importée — l'aperçu la signale, le
 * `confirm` la saute.
 */
export type CsvPreviewRowStatus = 'valid' | 'invalid' | 'duplicate'

export interface CsvPreviewRow {
  line: number
  raw: Record<string, string>
  errors: CsvRowError[]
  status: CsvPreviewRowStatus
}

export interface CsvPreviewRowKeys {
  line: number
  raw: Record<string, string>
  errors: CsvRowErrorKey[]
  status: CsvPreviewRowStatus
}

export interface CsvImportPreviewData {
  type: CsvImportType
  /** `null` pour un import de flotte (`boats`, `clients`). */
  boatId: number | null
  boatName: string | null
  totalRows: number
  validRows: number
  invalidRows: number
  duplicateRows: number
  rows: CsvPreviewRow[]
}

/**
 * Props de `settings/import_guide` (#872). `canOpenImport` : l'écran
 * `/settings/import` s'ouvre à cet utilisateur (un type importable ou les
 * exports) — sinon il repartirait sur la facturation, et le guide n'y
 * renvoie pas.
 */
export interface CsvImportGuideProps {
  canOpenImport: boolean
}

export interface CsvBoatOption {
  id: number
  name: string
}

export interface MaintenanceImportRow {
  performedAt: string
  title: string
  subject: string
  notes: string | null
  engineCaption: string | null
  sailCaption: string | null
  cost: number | null
}

export interface ExpenseImportRow {
  /** `YYYY-MM-DD` */
  date: string
  label: string
  amount: number
  category: BudgetEntryCategory
  description: string | null
}

export interface BoatImportRow {
  name: string
  /** Marque ramenée au nom du catalogue quand elle y figure, telle quelle sinon. */
  manufacturer: string | null
  model: string | null
  yearBuilt: number | null
  lengthM: number | null
  registrationNumber: string | null
  hullIdentificationNumber: string | null
  homePort: string | null
}

export interface ClientImportRow {
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  address: string | null
  notes: string | null
  gdprConsent: boolean
}

export type CsvImportRow = MaintenanceImportRow | ExpenseImportRow | BoatImportRow | ClientImportRow
export type CsvImportRows =
  | MaintenanceImportRow[]
  | ExpenseImportRow[]
  | BoatImportRow[]
  | ClientImportRow[]

export interface CsvParseResult<TRow> {
  previewRows: CsvPreviewRowKeys[]
  validRows: TRow[]
  totalRows: number
  missingHeaders: string[]
  /**
   * Le fichier dépasse `CSV_IMPORT_MAX_ROWS` (#774). Le parse s'arrête là :
   * inutile de valider des lignes qu'on refusera, et surtout inutile de les
   * garder en mémoire.
   */
  tooManyRows: boolean
}

/** Parse des dépenses avant détection des doublons — voir `markExpenseDuplicates`. */
export interface ExpenseParseResult extends CsvParseResult<ExpenseImportRow> {
  /** Aligné sur `previewRows` : la ligne validée, ou `null` si en erreur. */
  parsed: (ExpenseImportRow | null)[]
}

/**
 * Parse générique d'un type aux en-têtes tolérantes (`boats`, `clients`),
 * avant détection des doublons — même forme que `ExpenseParseResult`.
 */
export interface AliasedParseResult<TRow> extends CsvParseResult<TRow> {
  /** Aligné sur `previewRows` : la ligne validée, ou `null` si en erreur. */
  parsed: (TRow | null)[]
}

/**
 * Descripteur d'un type aux en-têtes tolérantes, passé à `parseAliasedTable`
 * (`app/services/aliased_table_service.ts`).
 */
export interface AliasedTableSpec<TKey extends string, TRow> {
  keys: readonly TKey[]
  aliases: Record<TKey, readonly string[]>
  required: readonly TKey[]
  validate: (raw: Record<string, string>) => { errors: CsvRowErrorKey[]; row: TRow | null }
}

/**
 * Dépassement du plafond `maxBoats` par un import de bateaux (#872) :
 * `current` est le nombre réel de bateaux actifs (il peut dépasser `limit`
 * après un changement de plan), `remaining` la place restante, bornée à 0.
 */
export interface BoatImportOverflow {
  limit: number
  current: number
  remaining: number
}

/** Modèle `.xlsx` d'un type d'import, pour une langue (`CSV_IMPORT_TEMPLATES`). */
export interface CsvImportTemplate {
  headers: readonly string[]
  example: readonly (string | number)[]
}

/** Résultat prêt pour le contrôleur, une fois les doublons marqués. */
export interface CsvImportPreviewResult extends CsvParseResult<CsvImportRow> {
  duplicateRows: number
}
