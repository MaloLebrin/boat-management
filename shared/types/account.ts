import type { OrgRole } from '#shared/types/organization'
import type { AppLocale } from '#shared/helpers/locale_path'
import type { ThemePreference } from '#shared/types/theme'

/**
 * Gestion du compte en libre-service (#886) : export de ses données, quitter
 * une organisation, supprimer son compte ou son organisation.
 */

/** Pourquoi une organisation ne peut pas être quittée. */
export type LeaveBlockedReason = 'last_admin' | 'only_organization'

/** Une adhésion, dans la zone « Mes organisations » de `/settings/me`. */
export interface AccountMembershipRow {
  organizationId: number
  name: string
  role: OrgRole
  isCurrent: boolean
  leaveBlockedReason: LeaveBlockedReason | null
}

/** Props de la zone dangereuse de `/settings/me`. */
export interface AccountSettingsProps {
  memberships: AccountMembershipRow[]
  /** Organisations dont l'utilisateur est le dernier admin : bloquent la suppression. */
  lastAdminOf: string[]
  graceDays: number
}

/** Props de la zone dangereuse de `/settings/org`. */
export interface OrganizationDeletionProps {
  /** Date de purge (ISO) si la suppression est programmée, sinon `null`. */
  scheduledFor: string | null
  graceDays: number
}

/** Fichier « Exporter mes données » (portabilité, art. 20 RGPD). */
export interface PersonalDataExport {
  format: 'fleetai.personal-data'
  version: 1
  exportedAt: string
  profile: {
    id: number
    email: string
    fullName: string | null
    locale: string | null
    theme: string | null
    emailVerifiedAt: string | null
    twoFactorEnabled: boolean
    notifyNewLogin: boolean
    lastLoginAt: string | null
    createdAt: string
  }
  memberships: { organizationId: number; organization: string; role: string; since: string }[]
  sessions: {
    ipAddress: string | null
    userAgent: string | null
    createdAt: string
    lastSeenAt: string | null
    revokedAt: string | null
  }[]
  pushSubscriptions: { userAgent: string | null; createdAt: string; lastUsedAt: string | null }[]
  /** Identités SSO Google / Microsoft liées au compte (#874). */
  ssoIdentities: {
    provider: string
    subject: string
    email: string | null
    createdAt: string
    lastLoginAt: string | null
  }[]
  notifications: {
    type: string
    title: string
    body: string | null
    readAt: string | null
    createdAt: string
  }[]
  auditLog: {
    organizationId: number
    action: string
    entityType: string | null
    entityId: number | null
    metadata: unknown
    createdAt: string
  }[]
  /** Saisies dont l'utilisateur est l'auteur (le contenu reste à l'organisation). */
  authored: {
    incidents: { id: number; boatId: number; type: string; occurredAt: string | null }[]
    equipmentActions: { id: number; boatId: number; label: string; createdAt: string }[]
    statusChanges: {
      boatId: number
      fromStatus: string | null
      toStatus: string
      createdAt: string
    }[]
    media: { entityType: string; originalFilename: string; createdAt: string }[]
  }
  assistantConversations: { createdAt: string; messages: unknown }[]
}

/**
 * Préférences personnelles modifiables depuis les réglages ou les sélecteurs
 * de l'en-tête (`AccountService.updatePreferences`). Seules les clés présentes
 * sont écrites.
 */
export interface AccountPreferencesInput {
  fullName?: string | null
  locale?: AppLocale
  theme?: ThemePreference
}
