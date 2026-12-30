import type { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Organization from '#models/organization'
import type { AiFeature } from '#shared/types/ai'

/**
 * Tokens IA d'une organisation sur un mois, par feature (#1346). Mesure pour le
 * back-office : le quota ne lit que `AiTokenUsage`.
 */
export default class AiFeatureTokenUsage extends BaseModel {
  static table = 'ai_feature_token_usages'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare organizationId: number

  /** `yyyy-MM`. */
  @column()
  declare month: string

  @column()
  declare feature: AiFeature

  /** Tokens payés par la clé de l'app. */
  @column()
  declare tokensUsed: number

  /** Tokens payés par la clé BYOK de l'organisation (copilote). */
  @column()
  declare byokTokensUsed: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => Organization)
  declare organization: BelongsTo<typeof Organization>
}
