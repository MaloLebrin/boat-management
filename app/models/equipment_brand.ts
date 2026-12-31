import EquipmentModel from '#models/equipment_model'
import type { GenericEquipmentCategory } from '#shared/types/boat'
import { BaseModel, afterDelete, afterSave, column, hasMany } from '@adonisjs/lucid/orm'
import { invalidateEquipmentCatalog } from '#utils/catalog_caches'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { DateTime } from 'luxon'

/**
 * Marque du catalogue d'équipements (#577) — référentiel global, sans
 * organisation.
 *
 * Comme `EngineBrand` (#573), ce modèle n'étend pas la classe générée de
 * `database/schema.ts` : les colonnes `jsonb` ont besoin de `prepare`/`consume`.
 */
export default class EquipmentBrand extends BaseModel {
  static table = 'equipment_brands'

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
  declare categories: GenericEquipmentCategory[]

  /** Orthographes et anciens noms rencontrés en saisie libre. */
  @column({
    prepare: (value: unknown) =>
      value === null || value === undefined ? value : JSON.stringify(value),
    consume: (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : value),
  })
  declare aliases: string[] | null

  @column()
  declare isActive: boolean

  /** Écrite depuis `/admin/catalogs` (#1362) : les seeders ne la réécrivent plus. */
  @column.dateTime()
  declare adminEditedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @hasMany(() => EquipmentModel)
  declare models: HasMany<typeof EquipmentModel>

  /**
   * Toute écriture périme le cache du catalogue dans ce process (#1063). Dans
   * une transaction, il est vidé de nouveau au commit : une lecture concurrente
   * a pu le réalimenter entre-temps avec l'état d'avant.
   */
  @afterSave()
  @afterDelete()
  static invalidateCatalogCache(row: EquipmentBrand) {
    invalidateEquipmentCatalog()
    row.$trx?.after('commit', invalidateEquipmentCatalog)
  }
}
