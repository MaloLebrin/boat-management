import type { AdminUserRecord } from '#services/admin_user_service'
import type { AdminUserDetail } from '#shared/types/admin'

/**
 * Fiche `/admin/users/:id` (#1124). Liste blanche de champs : le secret TOTP
 * lu pour calculer `twoFactorEnabled` ne sort pas, ni le `subject` SSO.
 */
export function toAdminUserDetail(record: AdminUserRecord, viewerId: number): AdminUserDetail {
  const { user, memberships, ssoIdentities, sessions } = record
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
    anonymizedAt: user.anonymizedAt?.toISO() ?? null,
    suspendedAt: user.suspendedAt?.toISO() ?? null,
    isSelf: user.id === viewerId,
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
