import { useCountries } from '~/composables/use_countries'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_CATALOG_FIELDS, isSharedCatalogKind } from '#shared/constants/admin_catalog'
import { SPARE_PART_CATALOG_INDEX } from '#shared/constants/spare_parts/spare_parts_content'
import type {
  AdminCatalogField,
  AdminCatalogKind,
  AdminCatalogUsage,
} from '#shared/types/admin_catalog'

/** Libellés de l'écran Référentiels (#1362) : vocabulaires et utilisation. */
export function useAdminCatalogLabels() {
  const { t } = useT()
  const { countryName } = useCountries()
  const { formatNumber } = useNumberFormat()

  /** « Embase – Turbine » : une même pièce existe dans plusieurs ensembles. */
  function partLabel(key: string): string {
    const part = SPARE_PART_CATALOG_INDEX.get(key)
    if (!part) return key
    const label = t(part.labelKey)
    return part.assemblyLabelKey ? `${t(part.assemblyLabelKey)} – ${label}` : label
  }

  function optionLabel(field: AdminCatalogField, value: string): string {
    return field.optionsKey ? t(`${field.optionsKey}.${value}`) : partLabel(value)
  }

  /** Catégorie, famille, pièce ou pays d'une ligne de la liste. */
  function tagLabel(kind: AdminCatalogKind, value: string): string {
    if (!isSharedCatalogKind(kind)) return countryName(value)
    const field = ADMIN_CATALOG_FIELDS[kind].find((candidate) => candidate.options?.includes(value))
    return field ? optionLabel(field, value) : value
  }

  function usageCount(key: 'linked' | 'matched' | 'organizations' | 'total', value: number) {
    return t(`admin.catalogs.usage.${key}`, {
      count: String(value),
      formatted: formatNumber(value),
    })
  }

  /** Lignes d'utilisation non nulles ; vide quand rien ne s'appuie sur l'entrée. */
  function usageLines(kind: AdminCatalogKind, usage: AdminCatalogUsage): string[] {
    if (kind === 'ports') return usage.linked > 0 ? [usageCount('total', usage.linked)] : []
    return [
      ...(usage.linked > 0 ? [usageCount('linked', usage.linked)] : []),
      ...(usage.matched > 0 ? [usageCount('matched', usage.matched)] : []),
      ...(usage.organizations > 0 ? [usageCount('organizations', usage.organizations)] : []),
    ]
  }

  return { optionLabel, tagLabel, usageLines }
}
