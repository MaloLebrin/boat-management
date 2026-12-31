import type Subscription from '#models/subscription'
import type { AdminOrganizationRecord } from '#services/admin_organization_service'
import { subscriptionState } from '#shared/helpers/subscription_state'
import type { AdminOrganizationDetail } from '#shared/types/admin'
import type { I18n } from '@adonisjs/i18n'
import { DateTime } from 'luxon'

/** Abonnement en cours, remise à 100 % encore valable ; sans date de fin, elle ne s'arrête pas. */
function isOffered(subscription: Subscription, now: DateTime): boolean {
  if (subscriptionState(subscription.status) !== 'live') return false
  if (Number(subscription.discountPercentOff ?? 0) < 100) return false
  return subscription.discountEnd === null || subscription.discountEnd > now
}

/**
 * Fiche `/admin/organizations/:id` (#1123). Le libellé des feature flags est
 * résolu ici : le namespace `featureFlags` reste côté serveur.
 */
export function toAdminOrganizationDetail(
  record: AdminOrganizationRecord,
  i18n: I18n,
  now: DateTime = DateTime.now()
): AdminOrganizationDetail {
  const { organization, members, boatCount, aiTokens, aiQuota, flagOverrides, ownerInvitation } =
    record
  const subscription = organization.subscription
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    plan: organization.plan,
    type: organization.type,
    fleetSize: organization.fleetSize,
    currency: organization.currency,
    requireTwoFactor: organization.requireTwoFactor,
    ssoDomain: organization.ssoDomain,
    storageUsedBytes: organization.storageUsedBytes,
    createdAt: organization.createdAt.toISO() ?? '',
    deletionRequestedAt: organization.deletionRequestedAt?.toISO() ?? null,
    subscription: subscription
      ? {
          status: subscription.status,
          planTier: subscription.planTier,
          billingInterval: subscription.billingInterval,
          cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          currentPeriodEnd: subscription.currentPeriodEnd.toISO() ?? '',
          offered: isOffered(subscription, now)
            ? { endsAt: subscription.discountEnd?.toISO() ?? null }
            : null,
          hasPaymentMethod: subscription.hasPaymentMethod,
        }
      : null,
    modules: organization.modules.map((row) => ({
      module: row.module,
      source: row.source,
      quantity: row.quantity,
    })),
    members: members.map((membership) => ({
      userId: membership.userId,
      fullName: membership.user.fullName,
      email: membership.user.email,
      role: membership.role,
      joinedAt: membership.createdAt.toISO() ?? '',
    })),
    boatCount,
    aiTokens,
    aiQuota,
    flagOverrides: flagOverrides.map((override) => ({
      flag: override.flag,
      label: i18n.t(`featureFlags.flags.${override.flag}.label`),
      enabled: override.enabled,
    })),
    ownerInvitation: ownerInvitation
      ? {
          email: ownerInvitation.email,
          expiresAt: ownerInvitation.expiresAt.toISO() ?? '',
          expired: ownerInvitation.expiresAt < now,
        }
      : null,
  }
}
