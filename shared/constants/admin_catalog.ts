import type {
  AdminCatalogField,
  AdminCatalogKind,
  AdminSharedCatalogKind,
} from '../types/admin_catalog.js'
import { GENERIC_EQUIPMENT_CATEGORIES } from '../types/boat.js'
import { BOAT_CATEGORIES } from '../types/boat_catalog.js'
import { ENGINE_CATALOG_FAMILIES } from '../types/engine_catalog.js'
import { ENGINE_FUELS } from './boats/boat_form_options.js'
import { SPARE_PART_CATALOG_INDEX } from './spare_parts/spare_parts_content.js'

/** Écran Référentiels (#1362). */
export const ADMIN_CATALOGS_PATH = '/admin/catalogs'

/** Référentiel ouvert par défaut. */
export const ADMIN_CATALOG_DEFAULT_KIND: AdminCatalogKind = 'boat-brands'

/** Bornes d'une année (fondation, production). */
export const ADMIN_CATALOG_YEAR_MIN = 1700
export const ADMIN_CATALOG_YEAR_MAX = 2100

/** Alias au plus par entrée. */
export const ADMIN_CATALOG_ALIASES_MAX = 50

/** Lignes par page de chaque référentiel. */
export const ADMIN_CATALOGS_PER_PAGE = 25

const NAME: AdminCatalogField = { name: 'name', type: 'text', required: true, maxLength: 160 }
const COUNTRY: AdminCatalogField = { name: 'country', type: 'country' }
const ALIASES: AdminCatalogField = { name: 'aliases', type: 'aliases' }
const IS_ACTIVE: AdminCatalogField = { name: 'isActive', type: 'boolean' }
const PRODUCTION: AdminCatalogField[] = [
  { name: 'productionStartYear', type: 'year' },
  { name: 'productionEndYear', type: 'year' },
]

/** Champs modifiables de chaque référentiel partagé, dans l'ordre du formulaire. */
export const ADMIN_CATALOG_FIELDS: Record<AdminSharedCatalogKind, readonly AdminCatalogField[]> = {
  'boat-brands': [
    NAME,
    COUNTRY,
    {
      name: 'categories',
      type: 'multiselect',
      required: true,
      options: BOAT_CATEGORIES,
      optionsKey: 'boats.options.category',
    },
    ALIASES,
    { name: 'foundedYear', type: 'year' },
    { name: 'discontinuedYear', type: 'year' },
    IS_ACTIVE,
  ],
  'boat-models': [
    NAME,
    {
      name: 'category',
      type: 'select',
      required: true,
      options: BOAT_CATEGORIES,
      optionsKey: 'boats.options.category',
    },
    { name: 'lengthM', type: 'decimal', max: 999, digits: 2 },
    ...PRODUCTION,
    ALIASES,
  ],
  'engine-brands': [
    NAME,
    COUNTRY,
    {
      name: 'families',
      type: 'multiselect',
      required: true,
      options: ENGINE_CATALOG_FAMILIES,
      optionsKey: 'boats.options.engineCatalogFamily',
    },
    ALIASES,
    IS_ACTIVE,
  ],
  'engine-models': [
    NAME,
    { name: 'modelCode', type: 'text', maxLength: 60 },
    {
      name: 'family',
      type: 'select',
      required: true,
      options: ENGINE_CATALOG_FAMILIES,
      optionsKey: 'boats.options.engineCatalogFamily',
    },
    { name: 'powerHp', type: 'decimal', max: 99_999, digits: 1 },
    { name: 'displacementCc', type: 'integer', max: 1_000_000 },
    { name: 'cylinders', type: 'integer', max: 64 },
    {
      name: 'strokeType',
      type: 'select',
      options: ['2_stroke', '4_stroke'],
      optionsKey: 'boats.options.strokeType',
    },
    {
      name: 'fuel',
      type: 'select',
      options: ENGINE_FUELS,
      optionsKey: 'boats.options.engineFuel',
    },
    ...PRODUCTION,
    ALIASES,
  ],
  'engine-part-references': [
    {
      name: 'partKey',
      type: 'select',
      required: true,
      createOnly: true,
      options: [...SPARE_PART_CATALOG_INDEX.keys()],
    },
    { name: 'reference', type: 'text', required: true, maxLength: 64 },
    { name: 'sourceLabel', type: 'text', required: true, maxLength: 120 },
    { name: 'sourceUrl', type: 'url' },
    { name: 'verifiedAt', type: 'date' },
  ],
  'equipment-brands': [
    NAME,
    COUNTRY,
    {
      name: 'categories',
      type: 'multiselect',
      required: true,
      options: GENERIC_EQUIPMENT_CATEGORIES,
      optionsKey: 'boats.options.genericEquipmentCategory',
    },
    ALIASES,
    IS_ACTIVE,
  ],
  'equipment-models': [
    NAME,
    {
      name: 'category',
      type: 'select',
      required: true,
      options: GENERIC_EQUIPMENT_CATEGORIES,
      optionsKey: 'boats.options.genericEquipmentCategory',
    },
    ...PRODUCTION,
    ALIASES,
  ],
}

/** Référentiels dont une entrée dépend d'un parent (marque, modèle moteur). */
export const ADMIN_CATALOG_PARENT_KINDS: Partial<Record<AdminCatalogKind, AdminSharedCatalogKind>> =
  {
    'boat-models': 'boat-brands',
    'engine-models': 'engine-brands',
    'engine-part-references': 'engine-models',
    'equipment-models': 'equipment-brands',
  }

export function isSharedCatalogKind(kind: AdminCatalogKind): kind is AdminSharedCatalogKind {
  return kind !== 'ports'
}
