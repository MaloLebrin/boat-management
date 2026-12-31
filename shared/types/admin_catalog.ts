/** Écran Référentiels du back-office plateforme (#1362). */

/**
 * Référentiels consultables. Les valeurs sont le segment d'URL
 * `/admin/catalogs/:kind`. Tous sont partagés par les clients, **sauf** `ports` :
 * chaque port appartient à une organisation, il est donc en lecture seule.
 */
export const ADMIN_CATALOG_KINDS = [
  'boat-brands',
  'boat-models',
  'engine-brands',
  'engine-models',
  'engine-part-references',
  'equipment-brands',
  'equipment-models',
  'ports',
] as const
export type AdminCatalogKind = (typeof ADMIN_CATALOG_KINDS)[number]

/** Référentiels partagés, que le back-office corrige et complète. */
export type AdminSharedCatalogKind = Exclude<AdminCatalogKind, 'ports'>

export const ADMIN_CATALOG_STATES = ['edited', 'inactive'] as const
export type AdminCatalogState = (typeof ADMIN_CATALOG_STATES)[number]

/** Les clés sont celles de la query string (`?q=&parent=&state=&page=`). */
export interface AdminCatalogFilters {
  q: string
  /** Id de la marque, du modèle moteur ou de l'organisation parente ; `null` : tous. */
  parent: number | null
  /** `''` : toutes les entrées. */
  state: AdminCatalogState | ''
  page: number
}

/**
 * Enregistrements clients qui s'appuient sur une entrée, bateaux en corbeille
 * et démo publique exclus.
 */
export interface AdminCatalogUsage {
  /** Rattachés par une clé étrangère. */
  linked: number
  /** Non rattachés, mais dont le texte saisi est le nom ou un alias de l'entrée. */
  matched: number
  /** Organisations concernées, tous enregistrements confondus. */
  organizations: number
}

/** Entrée lue en base, commune à tous les référentiels. */
export interface AdminCatalogRecord {
  id: number
  name: string
  /** `null` : le référentiel n'a pas de slug (référence constructeur, port). */
  slug: string | null
  aliases: string[]
  parentId: number | null
  parentName: string | null
  /** Catégories, familles ou pièce, en clés du vocabulaire du référentiel. */
  tags: string[]
  /** Précision propre au référentiel : code plaque, source, ville. */
  detail: string | null
  active: boolean
  edited: boolean
}

export interface AdminCatalogRow extends AdminCatalogRecord {
  usage: AdminCatalogUsage
}

export interface AdminCatalogOption {
  id: number
  label: string
}

export interface AdminCatalogPageMeta {
  total: number
  perPage: number
  currentPage: number
  lastPage: number
}

/** Props de la page `admin/catalogs/index`. */
export interface AdminCatalogsIndexProps {
  kind: AdminCatalogKind
  entries: { data: AdminCatalogRow[]; meta: AdminCatalogPageMeta }
  filters: AdminCatalogFilters
  /** Options du filtre `parent` ; vide pour une marque. */
  parents: AdminCatalogOption[]
}

/** Valeur d'un champ du formulaire ; une date est au format `YYYY-MM-DD`. */
export type AdminCatalogValue = string | number | boolean | string[] | null
export type AdminCatalogValues = Record<string, AdminCatalogValue>

export type AdminCatalogFieldType =
  | 'text'
  | 'url'
  | 'date'
  | 'year'
  | 'integer'
  | 'decimal'
  | 'country'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'aliases'

/** Champ d'un référentiel : le même contrat sert le formulaire et l'écriture. */
export interface AdminCatalogField {
  name: string
  type: AdminCatalogFieldType
  required?: boolean
  /** Fixé à la création, comme le slug et le parent. */
  createOnly?: boolean
  /** Valeurs admises d'un `select` ou d'un `multiselect`. */
  options?: readonly string[]
  /** Préfixe i18n de ces valeurs ; absent pour une pièce, qui a son propre libellé. */
  optionsKey?: string
  /** Longueur maximale d'un texte (taille de la colonne). */
  maxLength?: number
  /** Valeur maximale d'un nombre. */
  max?: number
  /** Décimales admises. */
  digits?: number
}

/** Entrée en cours de correction. */
export interface AdminCatalogEntry {
  id: number
  name: string
  slug: string | null
  parentName: string | null
  edited: boolean
  values: AdminCatalogValues
  usage: AdminCatalogUsage
}

/** Props de la page `admin/catalogs/form` ; `entry` vaut `null` à la création. */
export interface AdminCatalogFormProps {
  kind: AdminSharedCatalogKind
  entry: AdminCatalogEntry | null
  /** Parents possibles, à la création seulement : le parent est ensuite figé. */
  parents: AdminCatalogOption[]
  /** Parent présélectionné (`?parent=`). */
  parentId: number | null
  countryOptions: Array<{ value: string; label: string }>
}

/** Données validées d'une création ou d'une correction. */
export interface AdminCatalogInput {
  parentId?: number
  values: AdminCatalogValues
}
