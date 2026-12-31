import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import { normalizeCatalogText } from '#shared/helpers/boat_catalog'
import type {
  AdminCatalogKind,
  AdminCatalogRecord,
  AdminCatalogUsage,
} from '#shared/types/admin_catalog'
import { ADMIN_CATALOG_SOURCES, normalizedCatalogSql } from '#utils/admin_catalog_sources'
import db from '@adonisjs/lucid/services/db'

/** Ce que le décompte lit d'une entrée. */
type UsageEntry = Pick<
  AdminCatalogRecord,
  'id' | 'name' | 'slug' | 'aliases' | 'detail' | 'parentId'
>

/** Enregistrements clients d'une famille de catalogue. */
interface UsageAsset {
  /** `b` est toujours le bateau, qui porte l'organisation. */
  from: string
  brandSql: string
  modelSql: string
  /** Rattachement au modèle du catalogue ; `null` : un bateau n'en a pas. */
  link: { column: string; modelTable: string; brandColumn: string } | null
}

const BOATS: UsageAsset = {
  from: 'boats b',
  brandSql: normalizedCatalogSql('b.manufacturer'),
  modelSql: normalizedCatalogSql('b.model'),
  link: null,
}
const ENGINES: UsageAsset = {
  from: 'boat_engines e inner join boats b on b.id = e.boat_id',
  brandSql: normalizedCatalogSql('e.brand'),
  modelSql: normalizedCatalogSql('e.model'),
  link: {
    column: 'e.engine_model_id',
    modelTable: 'engine_models',
    brandColumn: 'engine_brand_id',
  },
}
const EQUIPMENT: UsageAsset = {
  from: 'boat_generic_equipment e inner join boats b on b.id = e.boat_id',
  brandSql: normalizedCatalogSql('e.brand'),
  modelSql: normalizedCatalogSql('e.model'),
  link: {
    column: 'e.equipment_model_id',
    modelTable: 'equipment_models',
    brandColumn: 'equipment_brand_id',
  },
}

/** Bateaux en corbeille et démo publique (recréée chaque nuit) exclus. */
const SCOPE = `inner join organizations o on o.id = b.organization_id and o.slug <> '${DEMO_ORG_SLUG}'
  where b.deleted_at is null`

interface LinkedRow {
  id: number
  organization_id: number
  total: number
}

interface MatchedRow {
  brand: string
  model: string | null
  organization_id: number
  total: number
}

/**
 * Combien d'enregistrements clients s'appuient sur une entrée de référentiel
 * (#1362). Deux décomptes, jamais additionnés deux fois : les rattachés par clé
 * étrangère, puis les non rattachés dont le texte est le nom ou un alias — le
 * même rapprochement que les formulaires et l'import.
 */
export default class AdminCatalogUsageService {
  async forRecords(
    kind: AdminCatalogKind,
    records: UsageEntry[]
  ): Promise<Map<number, AdminCatalogUsage>> {
    if (records.length === 0) return new Map()
    switch (kind) {
      case 'boat-brands':
        return this.#brands(BOATS, records)
      case 'boat-models':
        return this.#models(BOATS, 'boat-brands', records)
      case 'engine-brands':
        return this.#brands(ENGINES, records)
      case 'engine-models':
        return this.#models(ENGINES, 'engine-brands', records)
      case 'engine-part-references':
        return this.#references(records)
      case 'equipment-brands':
        return this.#brands(EQUIPMENT, records)
      case 'equipment-models':
        return this.#models(EQUIPMENT, 'equipment-brands', records)
      case 'ports':
        return this.#ports(records)
    }
  }

  async #brands(asset: UsageAsset, records: UsageEntry[]) {
    const tokens = new Map(records.map((record) => [record.id, this.#tokens(record)]))
    const [linked, matched] = await Promise.all([
      this.#linked(asset, records, 'brand'),
      this.#matched(asset, [...tokens.values()].flat(), null),
    ])
    return this.#collect(records, linked, (record) => {
      const own = new Set(tokens.get(record.id))
      return matched.filter((row) => own.has(row.brand))
    })
  }

  async #models(
    asset: UsageAsset,
    brandKind: 'boat-brands' | 'engine-brands' | 'equipment-brands',
    records: UsageEntry[]
  ) {
    const brandIds = [...new Set(records.map((record) => record.parentId!))]
    const brands: UsageEntry[] = await db
      .from(ADMIN_CATALOG_SOURCES[brandKind].table)
      .whereIn('id', brandIds)
      .select('id', 'name', 'slug', db.raw(`coalesce(aliases, '[]'::jsonb) as aliases`))
    const brandTokens = new Map(brands.map((brand) => [brand.id, this.#tokens(brand)]))
    const tokens = new Map(records.map((record) => [record.id, this.#tokens(record)]))

    const [linked, matched] = await Promise.all([
      this.#linked(asset, records, 'model'),
      this.#matched(asset, [...brandTokens.values()].flat(), [...tokens.values()].flat()),
    ])
    return this.#collect(records, linked, (record) => {
      const own = new Set(tokens.get(record.id))
      const brand = new Set(brandTokens.get(record.parentId!))
      return matched.filter((row) => brand.has(row.brand) && own.has(row.model ?? ''))
    })
  }

  /** Une référence s'affiche sur tous les moteurs de son modèle. */
  async #references(records: UsageEntry[]) {
    const modelIds = [...new Set(records.map((record) => record.parentId!))]
    const models: UsageEntry[] = await db
      .from('engine_models')
      .whereIn('id', modelIds)
      .select('id', 'name', 'slug', 'model_code as detail', 'engine_brand_id as parentId')
      .select(db.raw(`coalesce(aliases, '[]'::jsonb) as aliases`))
    const byModel = await this.#models(ENGINES, 'engine-brands', models)
    return new Map(records.map((record) => [record.id, byModel.get(record.parentId!)!]))
  }

  /** Emplacements, séjours, contrats et navigations d'un port. */
  async #ports(records: UsageEntry[]) {
    const { rows }: { rows: Array<{ id: number; total: number }> } = await db.rawQuery(
      `select p.id, (
         (select count(*) from pontoons where port_id = p.id)
         + (select count(*) from mouillages where port_id = p.id)
         + (select count(*) from marina_stays where port_id = p.id)
         + (select count(*) from mooring_contracts where port_id = p.id)
         + (select count(*) from navigation_logs
            where departure_port_id = p.id or arrival_port_id = p.id)
       )::int as total
       from ports p where p.id = any(?)`,
      [records.map((record) => record.id)]
    )
    return new Map(rows.map((row) => [row.id, { linked: row.total, matched: 0, organizations: 1 }]))
  }

  async #linked(
    asset: UsageAsset,
    records: UsageEntry[],
    level: 'brand' | 'model'
  ): Promise<LinkedRow[]> {
    if (!asset.link) return []
    const { column, modelTable, brandColumn } = asset.link
    const key = level === 'brand' ? `m.${brandColumn}` : 'm.id'
    const { rows } = await db.rawQuery(
      `select ${key} as id, b.organization_id, count(*)::int as total
       from ${asset.from}
       inner join ${modelTable} m on m.id = ${column}
       ${SCOPE} and ${key} = any(?)
       group by 1, 2`,
      [records.map((record) => record.id)]
    )
    return rows
  }

  /** `models` à `null` : la marque seule est rapprochée. */
  async #matched(
    asset: UsageAsset,
    brands: string[],
    models: string[] | null
  ): Promise<MatchedRow[]> {
    const { rows } = await db.rawQuery(
      `select ${asset.brandSql} as brand,
              ${models ? asset.modelSql : 'null::text'} as model,
              b.organization_id, count(*)::int as total
       from ${asset.from}
       ${SCOPE}
         ${asset.link ? `and ${asset.link.column} is null` : ''}
         and ${asset.brandSql} = any(?)
         ${models ? `and ${asset.modelSql} = any(?)` : ''}
       group by 1, 2, 3`,
      models ? [brands, models] : [brands]
    )
    return rows
  }

  #collect(
    records: UsageEntry[],
    linked: LinkedRow[],
    matchedOf: (record: UsageEntry) => MatchedRow[]
  ): Map<number, AdminCatalogUsage> {
    const sum = (rows: Array<{ total: number }>) =>
      rows.reduce((total, row) => total + row.total, 0)

    return new Map(
      records.map((record) => {
        const own = linked.filter((row) => row.id === record.id)
        const matched = matchedOf(record)
        const organizations = new Set([...own, ...matched].map((row) => row.organization_id))
        return [
          record.id,
          { linked: sum(own), matched: sum(matched), organizations: organizations.size },
        ]
      })
    )
  }

  /** Formes sous lesquelles une saisie désigne l'entrée (`detail` : code plaque d'un moteur). */
  #tokens(entry: UsageEntry): string[] {
    const forms = [entry.slug, entry.name, entry.detail, ...entry.aliases]
    return [...new Set(forms.map((form) => normalizeCatalogText(form ?? '')).filter(Boolean))]
  }
}
