import { FeatureFlagSchema } from '#database/schema'
import type { FeatureFlagKey } from '#shared/types/feature_flag'
import { column } from '@adonisjs/lucid/orm'

/**
 * État **global** d'un flag (#1104). Une ligne n'existe que si un admin
 * plateforme a tranché ; la clé n'est pas contrainte en base (une clé retirée
 * du code est ignorée), le type de `flag` dit seulement ce que le code lit.
 */
export default class FeatureFlag extends FeatureFlagSchema {
  static table = 'feature_flags'

  // Clé primaire textuelle : posée par le service, pas générée par la base.
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare flag: FeatureFlagKey
}
