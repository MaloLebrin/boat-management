import type { AdminActionRow, PlatformAdminActionRecord } from '#shared/types/admin'
import { isFeatureFlagKey } from '#shared/types/feature_flag'
import type { I18n } from '@adonisjs/i18n'

/**
 * Ligne du journal `/admin/actions` (#1127). Le libellé d'un flag vient du
 * namespace `featureFlags`, lu côté serveur seulement ; une clé retirée du
 * code depuis l'action garde son identifiant brut.
 */
export function toAdminActionRow(record: PlatformAdminActionRecord, i18n: I18n): AdminActionRow {
  return {
    id: record.id,
    action: record.action,
    targetType: record.targetType,
    targetId: record.targetId,
    targetLabel: targetLabel(record, i18n),
    adminUserId: record.adminUserId,
    adminEmail: record.adminEmail,
    organizationId: record.organizationId,
    organizationName: record.organizationName,
    metadata: record.metadata,
    ipAddress: record.ipAddress,
    createdAt: record.createdAt,
  }
}

function targetLabel(record: PlatformAdminActionRecord, i18n: I18n): string {
  if (record.targetType === 'featureFlag' && isFeatureFlagKey(record.targetId)) {
    return i18n.t(`featureFlags.flags.${record.targetId}.label`)
  }
  if (record.targetType === 'contactMessage') {
    // Pas de nom d'expéditeur : le message peut avoir été purgé depuis (#1136).
    return i18n.t('admin.actions.targets.contactMessage', { id: record.targetId.slice(0, 8) })
  }
  if (record.targetType === 'simulatorLeads') {
    return i18n.t('admin.actions.targets.simulatorLeads')
  }
  // Entrée de référentiel (#1362) : référentiel et nom au moment de l'action.
  if (record.targetType === 'catalogEntry' && record.metadata.catalog) {
    return `${i18n.t(`admin.catalogs.kinds.${record.metadata.catalog}`)} · ${record.metadata.after}`
  }
  // Import ou export relancé (#1365) : l'identifiant seul, rien du contenu.
  if (record.targetType === 'dataImport' || record.targetType === 'dataExport') {
    return i18n.t(`admin.actions.targets.${record.targetType}`, { id: record.targetId })
  }
  if (record.targetType === 'announcement') {
    // L'annonce peut avoir été supprimée depuis : son extrait est dans la ligne (#1364).
    return i18n.t('admin.actions.targets.announcement', { id: record.targetId })
  }
  // Compte cible (#1135) : son e-mail actuel, l'id s'il a disparu depuis.
  if (record.targetType === 'user' && record.targetUserEmail !== null) {
    return record.targetUserEmail
  }
  // Organisation (#1140) : son nom actuel, l'id si elle a disparu depuis.
  if (record.targetType === 'organization' && record.organizationName !== null) {
    return record.organizationName
  }
  return record.targetId
}
