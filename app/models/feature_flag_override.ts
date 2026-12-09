import { FeatureFlagOverrideSchema } from '#database/schema'
import Organization from '#models/organization'
import User from '#models/user'
import type { FeatureFlagKey } from '#shared/types/feature_flag'
import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

/**
 * Exception d'organisation pour un flag (#1104) : prioritaire sur l'état
 * global, qu'elle ouvre (`enabled`) ou ferme.
 */
export default class FeatureFlagOverride extends FeatureFlagOverrideSchema {
  static table = 'feature_flag_overrides'

  @column()
  declare flag: FeatureFlagKey

  @belongsTo(() => Organization)
  declare organization: BelongsTo<typeof Organization>

  @belongsTo(() => User, { foreignKey: 'updatedBy' })
  declare updater: BelongsTo<typeof User>
}
