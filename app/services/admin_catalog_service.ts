import { AdminCatalogEntryNotFoundError } from '#exceptions/platform_admin_errors'
import AdminCatalogUsageService from '#services/admin_catalog_usage_service'
import { ADMIN_CATALOGS_PER_PAGE } from '#shared/constants/admin_catalog'
import {
  clampInt,
  escapeLike,
  isPgIntegerId,
  normalizeEnum,
  toIntegerOrUndefined,
  toTrimmedStringOrUndefined,
} from '#shared/helpers/query'
import {
  ADMIN_CATALOG_STATES,
  type AdminCatalogFilters,
  type AdminCatalogKind,
  type AdminCatalogOption,
  type AdminCatalogRecord,
  type AdminCatalogRow,
  type AdminCatalogsIndexProps,
} from '#shared/types/admin_catalog'
import { ADMIN_CATALOG_SOURCES } from '#utils/admin_catalog_sources'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'

/**
 * Lecture des référentiels au back-office plateforme (#1362) : les sept tables
 * de catalogue partagées, et les ports des organisations en lecture seule.
 */
@inject()
export default class AdminCatalogService {
  constructor(private adminCatalogUsageService: AdminCatalogUsageService) {}

  normalizeFilters(qs: Record<string, unknown>): AdminCatalogFilters {
    return {
      q: (toTrimmedStringOrUndefined(qs.q) ?? '').slice(0, 100),
      parent: this.parentId(qs.parent),
      state: normalizeEnum(qs.state, ADMIN_CATALOG_STATES, '' as const),
      page: clampInt(toIntegerOrUndefined(qs.page) ?? 1, 1, 10_000),
    }
  }

  /** Id de parent d'une query string ; `null` s'il est absent ou mal formé. */
  parentId(value: unknown): number | null {
    const id = toIntegerOrUndefined(value)
    return id !== undefined && isPgIntegerId(id) ? id : null
  }

  /**
   * Par parent puis par nom. Une page au-delà de la dernière rend la dernière :
   * `meta.currentPage` dit la page réellement servie.
   */
  async search(
    kind: AdminCatalogKind,
    filters: AdminCatalogFilters
  ): Promise<AdminCatalogsIndexProps['entries']> {
    let paginator = await this.#list(kind, filters).paginate(filters.page, ADMIN_CATALOGS_PER_PAGE)
    if (paginator.total > 0 && filters.page > paginator.lastPage) {
      paginator = await this.#list(kind, filters).paginate(
        paginator.lastPage,
        ADMIN_CATALOGS_PER_PAGE
      )
    }
    const records = paginator.all() as AdminCatalogRecord[]
    const usage = await this.adminCatalogUsageService.forRecords(kind, records)

    return {
      data: records.map((record) => ({ ...record, usage: usage.get(record.id)! })),
      meta: {
        total: paginator.total,
        perPage: paginator.perPage,
        currentPage: paginator.currentPage,
        lastPage: paginator.lastPage,
      },
    }
  }

  async find(kind: AdminCatalogKind, id: number): Promise<AdminCatalogRow> {
    const record: AdminCatalogRecord | null = isPgIntegerId(id)
      ? await this.#base(kind).where('c.id', id).first()
      : null
    if (!record) throw new AdminCatalogEntryNotFoundError()
    const usage = await this.adminCatalogUsageService.forRecords(kind, [record])
    return { ...record, usage: usage.get(record.id)! }
  }

  /**
   * Parents d'un référentiel, par nom. `usedOnly` : ceux qui ont au moins une
   * entrée, pour le filtre de la liste.
   */
  async parentOptions(
    kind: AdminCatalogKind,
    { usedOnly }: { usedOnly: boolean }
  ): Promise<AdminCatalogOption[]> {
    const source = ADMIN_CATALOG_SOURCES[kind]
    if (!source.parent) return []

    const query = db
      .from(`${source.parent.table} as p`)
      .select('p.id', db.raw(`${source.parentNameSql} as label`))
      .orderByRaw(`lower(${source.parentNameSql}), p.id`)
    if (source.parent.joins) query.joinRaw(source.parent.joins)
    if (source.scopeSql) query.whereRaw(source.scopeSql)
    if (usedOnly) {
      query.whereRaw(
        `exists (select 1 from ${source.table} c where c.${source.parent.column} = p.id)`
      )
    }
    return query
  }

  #base(kind: AdminCatalogKind) {
    const source = ADMIN_CATALOG_SOURCES[kind]
    const query = db
      .from(`${source.table} as c`)
      .select(
        'c.id',
        db.raw(`${source.nameSql} as name`),
        db.raw(`${source.slugSql} as slug`),
        db.raw(`${source.aliasesSql} as aliases`),
        db.raw(source.parent ? 'p.id as "parentId"' : 'null::int as "parentId"'),
        db.raw(`${source.parentNameSql} as "parentName"`),
        db.raw(`${source.tagsSql} as tags`),
        db.raw(`${source.detailSql} as detail`),
        db.raw(`${source.activeSql} as active`),
        db.raw(`${source.editedSql} as edited`)
      )
    if (source.parent) {
      query.joinRaw(
        `inner join ${source.parent.table} p on p.id = c.${source.parent.column} ${source.parent.joins ?? ''}`
      )
    }
    if (source.scopeSql) query.whereRaw(source.scopeSql)
    return query
  }

  #list(kind: AdminCatalogKind, filters: AdminCatalogFilters) {
    const source = ADMIN_CATALOG_SOURCES[kind]
    const query = this.#base(kind)

    if (filters.q) {
      const needle = `%${escapeLike(filters.q)}%`
      // Le nom complet « marque modèle » se cherche d'un seul tenant.
      const searched = [
        `concat_ws(' ', ${source.parentNameSql}, ${source.nameSql})`,
        source.slugSql,
        source.detailSql,
        `${source.aliasesSql}::text`,
        `${source.tagsSql}::text`,
      ]
      query.where((sub) => {
        for (const sql of searched) sub.orWhereRaw(`${sql} ilike ?`, [needle])
      })
    }
    if (filters.parent !== null && source.parent) {
      query.where(`c.${source.parent.column}`, filters.parent)
    }
    if (filters.state === 'edited') query.whereRaw(source.editedSql)
    if (filters.state === 'inactive') query.whereRaw(`not (${source.activeSql})`)

    return query.orderByRaw(
      `lower(${source.parentNameSql}) nulls first, lower(${source.nameSql}), c.id`
    )
  }
}
