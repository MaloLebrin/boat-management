import type Organization from '#models/organization'
import type { AdminRecentOrganization } from '#shared/types/admin'

/** Ligne « Dernières inscriptions » du tableau de bord `/admin` (#1121). */
export function toAdminRecentOrganization(organization: Organization): AdminRecentOrganization {
  return {
    id: organization.id,
    name: organization.name,
    plan: organization.plan,
    createdAt: organization.createdAt.toISO() ?? '',
  }
}
