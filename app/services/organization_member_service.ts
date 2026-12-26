import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import Boat from '#models/boat'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import OrganizationMemberRemoved from '#events/organization_member_removed'
import OrganizationMemberRoleChanged from '#events/organization_member_role_changed'
import BoatOwnerService from '#services/boat_owner_service'
import { LastAdminError, MemberNotFoundError } from '#exceptions/organization_errors'
import type { OrgRole, OrganizationMemberData } from '#shared/types/organization'
import { ROLE_PERMISSIONS } from '#shared/types/permissions'
import db from '@adonisjs/lucid/services/db'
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
   * Crée l'adhésion manquante des comptes rattachés à l'organisation
   * (`users.organization_id`) : sans elle, ils n'apparaîtraient pas dans
   * l'annuaire. Rôle `member`, celui que `getEffectiveRoleInOrg` leur accorde
   * déjà : ouvrir une page ne donne aucun droit de plus (#1283).
   *
   * Seule exception, l'organisation sans aucun admin (propriétaire d'avant la
   * table pivot) : son compte le plus ancien devient `admin`, sinon personne ne
   * pourrait plus la gérer. Un membre retiré n'y arrive jamais par là : le
   * dernier admin ne peut pas être retiré.
   */
  private async ensureMembershipsForOrgUsers(orgId: number): Promise<void> {
    const usersWithoutMembership = await User.query()
      .where('organizationId', orgId)
      .whereDoesntHave('memberships', (query) => {
        query.where('organizationId', orgId)
      })
      .orderBy('id', 'asc')
    if (usersWithoutMembership.length === 0) return

    const admin = await OrganizationMembership.query()
      .where('organizationId', orgId)
      .where('role', 'admin')
      .first()

    for (const [index, user] of usersWithoutMembership.entries()) {
      const role: OrgRole = !admin && index === 0 ? 'admin' : 'member'
      await OrganizationMembership.firstOrCreate(
        { userId: user.id, organizationId: orgId },
        { userId: user.id, organizationId: orgId, role }
      )
    }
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

    await this.detach(membership, membership.user)
    await this.releaseOpenTasks(orgId, removedUserId)

    // Dispatch après commit : le listener écrit des notifications.
    const organization = await Organization.findOrFail(orgId)
    await OrganizationMemberRemoved.dispatch(organization, removedUserId, memberName)
  }

  /**
   * Supprime l'adhésion, les bateaux détenus dans l'organisation (portail
   * propriétaire) et, si c'était l'organisation active du compte, le
   * bascule sur la plus ancienne des restantes, ou sur aucune. Laisser
   * `users.organization_id` en place gardait l'accès ouvert (#1283). Partagé
   * par le retrait (`removeMember`) et le départ volontaire
   * (`AccountService.leaveOrganization`).
   */
  async detach(membership: OrganizationMembership, user: User): Promise<void> {
    const orgId = membership.organizationId

    await db.transaction(async (trx) => {
      membership.useTransaction(trx)
      await membership.delete()
      await BoatOwnerService.revokeInOrganization(user.id, orgId, trx)
      if (user.organizationId !== orgId) return

      const next = await OrganizationMembership.query({ client: trx })
        .where('userId', user.id)
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc')
        .first()
      user.useTransaction(trx)
      user.organizationId = next?.organizationId ?? null
      await user.save()
    })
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
