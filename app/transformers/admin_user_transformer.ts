import type { AdminUserRecord } from '#services/admin_user_service'
import { ACCOUNT_DELETION_GRACE_DAYS } from '#shared/constants/account_deletion'
import type { AdminUserDetail } from '#shared/types/admin'

/**
 * Fiche `/admin/users/:id` (#1124). Liste blanche de champs : le secret TOTP
 * lu pour calculer `twoFactorEnabled` ne sort pas, ni le `subject` SSO.
 */
export function toAdminUserDetail(record: AdminUserRecord): AdminUserDetail {
  const { user, memberships, ssoIdentities, sessions, deletionBlockedBy } = record
  const pendingDeletion = user.anonymizedAt === null ? user.deletionRequestedAt : null
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    locale: user.locale,
    emailVerifiedAt: user.emailVerifiedAt?.toISO() ?? null,
    twoFactorEnabled: user.hasTwoFactorEnabled,
    isPlatformAdmin: Boolean(user.isPlatformAdmin),
    createdAt: user.createdAt.toISO() ?? '',
    lastLoginAt: user.lastLoginAt?.toISO() ?? null,
    deletionRequestedAt: user.deletionRequestedAt?.toISO() ?? null,
    deletionScheduledFor:
      pendingDeletion?.plus({ days: ACCOUNT_DELETION_GRACE_DAYS }).toISO() ?? null,
    deletionBlockedBy,
    anonymizedAt: user.anonymizedAt?.toISO() ?? null,
    suspendedAt: user.suspendedAt?.toISO() ?? null,
    memberships: memberships.map((membership) => ({
      organizationId: membership.organizationId,
      name: membership.organization.name,
      plan: membership.organization.plan,
      role: membership.role,
      joinedAt: membership.createdAt.toISO() ?? '',
    })),
    ssoIdentities: ssoIdentities.map((identity) => ({
      provider: identity.provider,
      linkedAt: identity.createdAt.toISO() ?? '',
      lastLoginAt: identity.lastLoginAt?.toISO() ?? null,
    })),
    sessions,
  }
}
