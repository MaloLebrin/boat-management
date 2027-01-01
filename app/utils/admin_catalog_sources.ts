import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { AdminCatalogKind } from '#shared/types/admin_catalog'

/**
 * Lecture SQL de chaque référentiel (#1362) : huit tables, une seule forme de
 * ligne. `c` est la table du référentiel, `p` son parent. Tout est littéral :
 * aucune valeur de requête n'entre dans ces fragments.
 */
export interface AdminCatalogSource {
  table: string
  /** Table parente et clé étrangère qui y mène. */
  parent: { table: string; column: string; joins?: string } | null
  parentNameSql: string
  nameSql: string
  slugSql: string
  aliasesSql: string
  /** Tableau jsonb de clés de vocabulaire. */
  tagsSql: string
  detailSql: string
  activeSql: string
  editedSql: string
  /** Condition toujours appliquée. */
  scopeSql?: string
}

const CATALOG = {
  nameSql: 'c.name',
  slugSql: 'c.slug',
  aliasesSql: `coalesce(c.aliases, '[]'::jsonb)`,
  detailSql: 'null::text',
  activeSql: 'true',
  editedSql: 'c.admin_edited_at is not null',
}

const BRAND = { ...CATALOG, parent: null, parentNameSql: 'null::text', activeSql: 'c.is_active' }

const MODEL = { ...CATALOG, parentNameSql: 'p.name' }

export const ADMIN_CATALOG_SOURCES: Record<AdminCatalogKind, AdminCatalogSource> = {
  'boat-brands': { ...BRAND, table: 'boat_brands', tagsSql: 'c.categories' },
  'boat-models': {
    ...MODEL,
    table: 'boat_models',
    parent: { table: 'boat_brands', column: 'boat_brand_id' },
    tagsSql: 'jsonb_build_array(c.category)',
  },
  'engine-brands': { ...BRAND, table: 'engine_brands', tagsSql: 'c.families' },
  'engine-models': {
    ...MODEL,
    table: 'engine_models',
    parent: { table: 'engine_brands', column: 'engine_brand_id' },
    tagsSql: 'jsonb_build_array(c.family)',
    detailSql: 'c.model_code',
  },
  'engine-part-references': {
    ...CATALOG,
    table: 'engine_part_references',
    parent: {
      table: 'engine_models',
      column: 'engine_model_id',
      joins: 'inner join engine_brands g on g.id = p.engine_brand_id',
    },
    parentNameSql: `g.name || ' ' || p.name`,
    nameSql: 'c.reference',
    slugSql: 'null::text',
    aliasesSql: `'[]'::jsonb`,
    tagsSql: 'jsonb_build_array(c.part_key)',
    detailSql: 'c.source_label',
  },
  'equipment-brands': { ...BRAND, table: 'equipment_brands', tagsSql: 'c.categories' },
  'equipment-models': {
    ...MODEL,
    table: 'equipment_models',
    parent: { table: 'equipment_brands', column: 'equipment_brand_id' },
    tagsSql: 'jsonb_build_array(c.category)',
  },
  'ports': {
    ...MODEL,
    table: 'ports',
    parent: { table: 'organizations', column: 'organization_id' },
    slugSql: 'null::text',
    aliasesSql: `'[]'::jsonb`,
    tagsSql: `case when c.country is null then '[]'::jsonb else jsonb_build_array(c.country) end`,
    detailSql: 'c.city',
    editedSql: 'false',
    scopeSql: `p.slug <> '${DEMO_ORG_SLUG}'`,
  },
}

/**
 * `normalizeCatalogText()` en SQL : minuscules, sans accent, espace ni
 * ponctuation. La décomposition NFD sépare les accents, que le remplacement
 * retire avec le reste.
 */
export function normalizedCatalogSql(column: string): string {
  return `regexp_replace(lower(normalize(${column}, NFD)), '[^a-z0-9]+', '', 'g')`
}
