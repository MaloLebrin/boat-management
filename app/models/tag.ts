import { BaseModel, column, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import type { DateTime } from 'luxon'
import Tagging from '#models/tagging'
import type { TagColor } from '#shared/types/tag'

/** Tag du catalogue d'une organisation (#1157). */
export default class Tag extends BaseModel {
  static table = 'tags'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare organizationId: number

  @column()
  declare name: string

  /** Clé d'unicité, tenue par `TagService` via `normalizeTagName`. */
  @column()
  declare normalizedName: string

  @column()
  declare color: TagColor

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @hasMany(() => Tagging)
  declare taggings: HasMany<typeof Tagging>
}
