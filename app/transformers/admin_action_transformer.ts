import type { AdminActionRow, PlatformAdminActionRecord } from '#shared/types/admin'
import { isFeatureFlagKey } from '#shared/types/feature_flag'
import type { I18n } from '@adonisjs/i18n'

/**
 * Ligne du journal `/admin/actions` (#1127). Le libellé d'un flag vient du
 * namespace `featureFlags`, lu côté serveur seulement ; une clé retirée du
 * code depuis l'action garde son identifiant brut.
 */
export function toAdminActionRow(record: PlatformAdminActionRecord, i18n: I18n): AdminActionRow {
  return { ...record, targetLabel: targetLabel(record, i18n) }
}

function targetLabel(record: PlatformAdminActionRecord, i18n: I18n): string {
  if (record.targetType === 'featureFlag' && isFeatureFlagKey(record.targetId)) {
    return i18n.t(`featureFlags.flags.${record.targetId}.label`)
  }
  if (record.targetType === 'contactMessage') {
    // Pas de nom d'expéditeur : le message peut avoir été purgé depuis (#1136).
    return i18n.t('admin.actions.targets.contactMessage', { id: record.targetId.slice(0, 8) })
  }
  return record.targetId
}
