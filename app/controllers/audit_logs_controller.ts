import OrganizationService from '#services/organization_service'
import AuditLogService from '#services/audit_log_service'
import OrganizationMemberService from '#services/organization_member_service'
import OrganizationPolicy from '#policies/organization_policy'
import { auditLogFiltersValidator } from '#validators/audit_log'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class AuditLogsController {
  constructor(
    private auditLogService: AuditLogService,
    private memberService: OrganizationMemberService,
    private organizationService: OrganizationService
  ) {}

  async index({ inertia, auth, bouncer, request, response, impersonation }: HttpContext) {
    const user = await auth.authenticate()
    await this.organizationService.loadForUser(user)

    if (!this.auditLogService.canAccessAuditLog(user.organization)) {
      return response.redirect('/settings/billing')
    }

    await bouncer.with(OrganizationPolicy).authorize('viewAuditLog')

    const filters = await auditLogFiltersValidator.validate(request.qs())

    const [auditLog, members] = await Promise.all([
      this.auditLogService.list(user.organizationId!, filters),
      this.memberService.listMembers(user.organizationId!, { repair: !impersonation }),
    ])

    return inertia.render('settings/audit_log', {
      auditLog,
      filters,
      members: members.map((m) => ({
        id: m.userId,
        fullName: m.fullName,
        email: m.email,
      })),
    })
  }
}
