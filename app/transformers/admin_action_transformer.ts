import type { AdminActionRow, PlatformAdminActionRecord } from '#shared/types/admin'
import { isFeatureFlagKey } from '#shared/types/feature_flag'
import type { I18n } from '@adonisjs/i18n'

/**
 * Ligne du journal `/admin/actions` (#1127). Le libellé d'un flag vient du
 * namespace `featureFlags`, lu côté serveur seulement ; une clé retirée du
 * code depuis l'action garde son identifiant brut. Un compte visé (#1135)
 * s'affiche par son adresse actuelle — anonymisé, c'est l'adresse neutre.
 */
export function toAdminActionRow(record: PlatformAdminActionRecord, i18n: I18n): AdminActionRow {
  const { targetUserEmail, ...row } = record
  return { ...row, targetLabel: targetLabel(record, i18n) }
}

function targetLabel(record: PlatformAdminActionRecord, i18n: I18n): string {
  if (record.targetType === 'featureFlag' && isFeatureFlagKey(record.targetId)) {
    return i18n.t(`featureFlags.flags.${record.targetId}.label`)
  }
  if (record.targetType === 'user' && record.targetUserEmail !== null) {
    return record.targetUserEmail
  }
  return record.targetId
}
