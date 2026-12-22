import AuditLogService from '#services/audit_log_service'
import OrganizationMemberService from '#services/organization_member_service'
import OrganizationPolicy from '#policies/organization_policy'
import BoatListService from '#services/boat_list_service'
import { LastAdminError, MemberNotFoundError } from '#exceptions/organization_errors'
import { updateMemberRoleValidator } from '#validators/organization_member'
import type { OrganizationMembersPageProps } from '#shared/types/organization'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class OrganizationMembersController {
  constructor(
    private memberService: OrganizationMemberService,
    private auditLogService: AuditLogService,
    private boatListService: BoatListService
  ) {}

  async index({ inertia, auth, bouncer, impersonation }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(OrganizationPolicy).authorize('viewMembers')

    // Impersonation (#1141) : lecture seule, pas d'auto-réparation des adhésions.
    const [members, canManageMembers, boatOptions] = await Promise.all([
      this.memberService.listMembers(user.organizationId!, { repair: !impersonation }),
      bouncer.with(OrganizationPolicy).allows('manageMembers'),
      // Sélecteur de bateaux d'une invitation `boat_owner` (#1186).
      this.boatListService.listNamesForOrg(user),
    ])

    return inertia.render('organization/members', {
      members,
      canManageMembers,
      boatOptions,
    } satisfies OrganizationMembersPageProps)
  }

  // Pas de `store` : un membre s'ajoute par invitation (`POST
  // /organization/invitations`), jamais par rattachement direct d'un compte
  // existant — il faut son accord, et un propriétaire ses bateaux (#1186).

  async update({ request, params, response, auth, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(OrganizationPolicy).authorize('manageMembers')

    try {
      const payload = await request.validateUsing(updateMemberRoleValidator)
      await this.memberService.updateRole(Number(params.id), user.organizationId!, payload.role)
      await this.auditLogService.log({
        organizationId: user.organizationId!,
        userId: user.id,
        action: 'member.update_role',
        entityType: 'membership',
        entityId: Number(params.id),
        metadata: { role: payload.role },
      })
    } catch (error) {
      if (error instanceof MemberNotFoundError) {
        session.flash('error', i18n.t('flash.members.notFound'))
        return response.redirect().back()
      }
      if (error instanceof LastAdminError) {
        session.flash('error', i18n.t('flash.members.lastAdmin'))
        return response.redirect().back()
      }
      throw error
    }

    return response.redirect().back()
  }

  async destroy({ params, response, auth, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    await bouncer.with(OrganizationPolicy).authorize('manageMembers')

    try {
      await this.memberService.removeMember(Number(params.id), user.organizationId!)
      await this.auditLogService.log({
        organizationId: user.organizationId!,
        userId: user.id,
        action: 'member.remove',
        entityType: 'membership',
        entityId: Number(params.id),
      })
    } catch (error) {
      if (error instanceof MemberNotFoundError) {
        session.flash('error', i18n.t('flash.members.notFound'))
        return response.redirect().back()
      }
      if (error instanceof LastAdminError) {
        session.flash('error', i18n.t('flash.members.lastAdmin'))
        return response.redirect().back()
      }
      throw error
    }

    return response.redirect().back()
  }
}
