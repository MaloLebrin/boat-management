import type {
  AdminCatalogEntry,
  AdminCatalogRow,
  AdminCatalogValues,
} from '#shared/types/admin_catalog'

/** Entrée de référentiel ouverte en correction (#1362). */
export function toAdminCatalogEntry(
  row: AdminCatalogRow,
  values: AdminCatalogValues
): AdminCatalogEntry {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentName: row.parentName,
    edited: row.edited,
    values,
    usage: row.usage,
  }
}
