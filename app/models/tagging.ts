import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { DateTime } from 'luxon'
import Tag from '#models/tag'

/**
 * Lien entre un tag et un objet de la flotte (#1157). Chaque entité taggable
 * ajoute sa colonne de clé étrangère (lots B à D de l'épopée #1156).
 */
export default class Tagging extends BaseModel {
  static table = 'taggings'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare tagId: number

  /** Article d'inventaire tagué (#1163). */
  @column()
  declare inventoryItemId: number | null

  /** Moteur tagué (#1255). */
  @column()
  declare boatEngineId: number | null

  /** Pièce moteur taguée (#1255). */
  @column()
  declare boatEnginePartId: number | null

  /** Équipement générique tagué (#1329). */
  @column()
  declare boatGenericEquipmentId: number | null

  /** Voile taguée (#1329). */
  @column()
  declare boatSailId: number | null

  /** Batterie taguée (#1329). */
  @column()
  declare boatBatteryId: number | null

  /** Équipement de sécurité tagué (#1329). */
  @column()
  declare boatSafetyEquipmentId: number | null

  /** Réservoir tagué (#1329). */
  @column()
  declare boatTankId: number | null

  /** Gréement tagué (#1329). */
  @column()
  declare boatRigId: number | null

  /** Appareil d'instruments tagué (#1329). */
  @column()
  declare boatInstrumentDeviceId: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => Tag)
  declare tag: BelongsTo<typeof Tag>
}
