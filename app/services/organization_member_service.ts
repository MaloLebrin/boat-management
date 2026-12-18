import { normalizeEmail } from '#shared/helpers/email'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import Boat from '#models/boat'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import OrganizationMemberRemoved from '#events/organization_member_removed'
import OrganizationMemberRoleChanged from '#events/organization_member_role_changed'
import {
  AlreadyMemberError,
  LastAdminError,
  MemberNotFoundError,
  UserNotFoundError,
} from '#exceptions/organization_errors'
import type { OrgRole, OrganizationMemberData } from '#shared/types/organization'
import { ROLE_PERMISSIONS } from '#shared/types/permissions'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

export default class OrganizationMemberService {
  /**
   * `repair: false` : pas d'auto-réparation des adhésions manquantes — lecture
   * pure, pour une impersonation en lecture seule (#1141).
   */
  async listMembers(
    orgId: number,
    options: { repair?: boolean } = {}
  ): Promise<OrganizationMemberData[]> {
    if (options.repair !== false) await this.ensureMembershipsForOrgUsers(orgId)

    const memberships = await OrganizationMembership.query()
      .where('organizationId', orgId)
      .preload('user')
      .orderBy('created_at', 'asc')

    return memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      fullName: m.user.fullName,
      email: m.user.email,
      role: m.role,
      // Colonne « 2FA » de l'annuaire (#884).
      twoFactorEnabled: m.user.hasTwoFactorEnabled,
    }))
  }

  /**
   * Ensures every user attached to the organization has a membership row.
   * The organization owner (and any user with `organizationId` set) must appear
   * in the members list, but the list is built from `organization_memberships`.
   * A user without a membership row — data drift, or an org owner created before
   * the membership backfill — would otherwise be invisible. This self-heals that
   * drift by creating the missing membership as 'admin'. Idempotent: the unique
   * (user_id, organization_id) constraint makes re-runs no-ops.
   */
  private async ensureMembershipsForOrgUsers(orgId: number): Promise<void> {
    const usersWithoutMembership = await User.query()
      .where('organizationId', orgId)
      .whereDoesntHave('memberships', (query) => {
        query.where('organizationId', orgId)
      })

    for (const user of usersWithoutMembership) {
      await OrganizationMembership.firstOrCreate(
        { userId: user.id, organizationId: orgId },
        { userId: user.id, organizationId: orgId, role: 'admin' }
      )
    }
  }

  async addMember(orgId: number, email: string, role: OrgRole): Promise<OrganizationMembership> {
    const user = await User.findBy('email', normalizeEmail(email))
    if (!user) throw new UserNotFoundError()

    const existing = await OrganizationMembership.query()
      .where('userId', user.id)
      .where('organizationId', orgId)
      .first()
    if (existing) throw new AlreadyMemberError()

    return OrganizationMembership.create({ userId: user.id, organizationId: orgId, role })
  }

  async updateRole(membershipId: number, orgId: number, role: OrgRole): Promise<void> {
    const membership = await OrganizationMembership.query()
      .where('id', membershipId)
      .where('organizationId', orgId)
      .preload('user')
      .first()
    if (!membership) throw new MemberNotFoundError()

    if (role !== 'admin' && membership.role === 'admin') {
      await this.ensureNotLastAdmin(orgId, membership.userId)
    }

    const fromRole = membership.role
    if (fromRole === role) return

    membership.role = role
    await membership.save()
    if (!ROLE_PERMISSIONS[role].has('maintenance.edit')) {
      await this.releaseOpenTasks(orgId, membership.userId)
    }

    // Dispatch après commit : le listener écrit des notifications.
    await this.notifyRoleChanged(membership, fromRole)
  }

  /**
   * Transfert de propriété (#1140) : le membre passe `admin`, dans la
   * transaction de l'appelant. Les autres admins gardent leur rôle : la règle
   * « jamais sans admin » (`ensureNotLastAdmin`) reste tenue sans rien
   * rétrograder. `membership` doit avoir été lue (et verrouillée) dans `trx`,
   * `user` préchargé. Rend le rôle d'avant ; l'appelant notifie après commit
   * avec `notifyRoleChanged`.
   */
  async promoteToAdmin(
    membership: OrganizationMembership,
    trx: TransactionClientContract
  ): Promise<OrgRole> {
    const fromRole = membership.role
    membership.role = 'admin'
    membership.useTransaction(trx)
    await membership.save()
    return fromRole
  }

  /**
   * Notifie le membre et les admins d'un changement de rôle — à appeler
   * **après commit** : le listener écrit des notifications.
   */
  async notifyRoleChanged(membership: OrganizationMembership, fromRole: OrgRole): Promise<void> {
    const organization = await Organization.findOrFail(membership.organizationId)
    const memberName = membership.user.fullName ?? membership.user.email
    await OrganizationMemberRoleChanged.dispatch(
      organization,
      membership.userId,
      memberName,
      fromRole,
      membership.role
    )
  }

  async removeMember(membershipId: number, orgId: number): Promise<void> {
    const membership = await OrganizationMembership.query()
      .where('id', membershipId)
      .where('organizationId', orgId)
      .preload('user')
      .first()
    if (!membership) throw new MemberNotFoundError()

    if (membership.role === 'admin') {
      await this.ensureNotLastAdmin(orgId, membership.userId)
    }

    // Capturer l'identité avant la suppression de la ligne de membership.
    const removedUserId = membership.userId
    const memberName = membership.user.fullName ?? membership.user.email

    await membership.delete()
    await this.releaseOpenTasks(orgId, removedUserId)

    // Dispatch après commit : le listener écrit des notifications.
    const organization = await Organization.findOrFail(orgId)
    await OrganizationMemberRemoved.dispatch(organization, removedUserId, memberName)
  }

  /**
   * Libère les tâches ouvertes confiées à un membre qui ne peut plus les
   * traiter (retiré, ou rôle sans `maintenance.edit`) : elles redeviennent
   * « non assignées », donc les rappels d'échéance repartent vers les admins
   * au lieu de viser un ex-membre (#868). Les tâches terminées gardent leur
   * assigné — c'est l'historique de qui a fait le travail.
   */
  async releaseOpenTasks(orgId: number, userId: number): Promise<void> {
    await BoatMaintenanceTask.query()
      .where('assigneeId', userId)
      .where('status', 'open')
      .whereIn('boatId', Boat.query().where('organizationId', orgId).select('id'))
      .update({ assigneeId: null, assignedAt: null })
  }

  private async ensureNotLastAdmin(orgId: number, excludeUserId: number): Promise<void> {
    const adminCount = await OrganizationMembership.query()
      .where('organizationId', orgId)
      .where('role', 'admin')
      .whereNot('userId', excludeUserId)
      .count('* as total')

    const count = Number((adminCount[0] as any).$extras.total)
    if (count === 0) throw new LastAdminError()
  }
}
