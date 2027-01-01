import EngineModel from '#models/engine_model'
import type { EngineCatalogFamily, EngineReferencePattern } from '#shared/types/engine_catalog'
import { BaseModel, afterDelete, afterSave, column, hasMany } from '@adonisjs/lucid/orm'
import { invalidateEngineCatalog } from '#utils/catalog_caches'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { DateTime } from 'luxon'

/**
 * Marque du catalogue moteur (#573) — référentiel global, sans organisation.
 *
 * Comme `BoatBrand` (#571), ce modèle n'étend pas la classe générée de
 * `database/schema.ts` : les colonnes `jsonb` ont besoin de `prepare`/`consume`.
 */
export default class EngineBrand extends BaseModel {
  static table = 'engine_brands'

  @column({ isPrimary: true })
  declare id: number

  /** Identifiant stable à vie — jamais renommé. */
  @column()
  declare slug: string

  /** Nom commercial officiel, casse et accents compris — jamais traduit. */
  @column()
  declare name: string

  @column()
  declare country: string | null

  @column({
    prepare: (value: unknown) =>
      value === null || value === undefined ? value : JSON.stringify(value),
    consume: (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : value),
  })
  declare families: EngineCatalogFamily[]

  /** Orthographes et anciens noms rencontrés en saisie libre. */
  @column({
    prepare: (value: unknown) =>
      value === null || value === undefined ? value : JSON.stringify(value),
    consume: (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : value),
  })
  declare aliases: string[] | null

  @column()
  declare isActive: boolean

  /**
   * Où trouver la plaque signalétique chez cette marque (#575) — clés i18n,
   * `null` tant que le contenu n'a pas été écrit pour elle.
   */
  @column()
  declare plateLocationKey: string | null

  @column()
  declare plateExampleKey: string | null

  /** Motif de décodage des références constructeur (#575), si la marque en a un. */
  @column({
    prepare: (value: unknown) =>
      value === null || value === undefined ? value : JSON.stringify(value),
    consume: (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : value),
  })
  declare referencePattern: EngineReferencePattern | null

  /** Écrite depuis `/admin/catalogs` (#1362) : les seeders ne la réécrivent plus. */
  @column.dateTime()
  declare adminEditedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @hasMany(() => EngineModel)
  declare models: HasMany<typeof EngineModel>

  /**
   * Toute écriture périme le cache du catalogue dans ce process (#1063). Dans
   * une transaction, il est vidé de nouveau au commit : une lecture concurrente
   * a pu le réalimenter entre-temps avec l'état d'avant.
   */
  @afterSave()
  @afterDelete()
  static invalidateCatalogCache(row: EngineBrand) {
    invalidateEngineCatalog()
    row.$trx?.after('commit', invalidateEngineCatalog)
  }
}
