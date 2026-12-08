import { CATALOG_CACHE_TTL_MS, ProcessCache } from '#utils/process_cache'
import type { EngineBrandOption, EngineModelOption } from '#shared/types/engine_catalog'
import type { EquipmentBrandOption, EquipmentModelOption } from '#shared/types/equipment_catalog'
import type { SailLoftOption } from '#shared/types/sail_loft'

/**
 * Caches des référentiels de catalogue (#1063) : moteurs (#573), équipements
 * (#577) et voileries (#578). Seules les **listes complètes** y entrent — une
 * recherche `q`, une limite ou un rapprochement lisent toujours la base.
 *
 * Trois invalidations, de la plus fréquente à la plus rare :
 * - le redémarrage du process, donc chaque déploiement ;
 * - une écriture par les modèles dans ce process (hooks `afterSave` /
 *   `afterDelete` de `EngineBrand`, `EngineModel`, `EquipmentBrand`,
 *   `EquipmentModel`, `SailLoft`) ;
 * - le TTL, pour un `db:seed` joué depuis un autre process.
 *
 * Vivent ici plutôt que dans les services : les modèles les invalident, et un
 * modèle n'importe pas un service.
 */
export const engineCatalogCache = {
  brands: new ProcessCache<EngineBrandOption[]>(CATALOG_CACHE_TTL_MS),
  models: new ProcessCache<EngineModelOption[]>(CATALOG_CACHE_TTL_MS),
}

export const equipmentCatalogCache = {
  brands: new ProcessCache<EquipmentBrandOption[]>(CATALOG_CACHE_TTL_MS),
  models: new ProcessCache<EquipmentModelOption[]>(CATALOG_CACHE_TTL_MS),
}

export const sailLoftCache = new ProcessCache<SailLoftOption[]>(CATALOG_CACHE_TTL_MS)

export function invalidateEngineCatalog(): void {
  engineCatalogCache.brands.clear()
  engineCatalogCache.models.clear()
}

export function invalidateEquipmentCatalog(): void {
  equipmentCatalogCache.brands.clear()
  equipmentCatalogCache.models.clear()
}

export function invalidateSailLofts(): void {
  sailLoftCache.clear()
}
