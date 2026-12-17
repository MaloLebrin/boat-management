import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Organization from '#models/organization'

export default class AiTokenUsage extends BaseModel {
  static table = 'ai_token_usages'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare organizationId: number

  @column()
  declare month: string

  /** Tokens payés par la clé de l'app : seuls ils comptent dans le quota. */
  @column()
  declare tokensUsed: number

  /**
   * Tokens payés par la clé BYOK de l'organisation (#1132). Mesurés, mais
   * hors quota et hors notification de seuil : l'org les paie elle-même.
   */
  @column()
  declare byokTokensUsed: number

  /**
   * Tokens réservés le temps d'un appel IA en vol, puis relâchés (#776).
   * Distincte de `tokensUsed` : les seuils de notification et les statistiques
   * ne lisent que la consommation réelle.
   */
  @column()
  declare reservedTokens: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => Organization)
  declare organization: BelongsTo<typeof Organization>
}
