import AdminOrganizationManagementService from '#services/admin_organization_management_service'
import AdminOrganizationService from '#services/admin_organization_service'
import { toAdminOrganizationDetail } from '#transformers/admin_organization_transformer'
import {
  adminAiQuotaOverrideValidator,
  adminOwnershipTransferValidator,
} from '#validators/admin_organization'
import type {
  AdminOrganizationShowProps,
  AdminOrganizationsIndexProps,
  PlatformAdminActor,
} from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : organisations clientes (#1123) et leur gestion —
 * transfert de propriété, surcharge temporaire du quota IA (#1140). Monté
 * derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur. Une
 * organisation absente ou un garde-fou refusé est une `DomainError` traduite
 * par le handler. Chaque action est consignée au journal des actions admin ;
 * la confirmation se joue côté écran.
 */
@inject()
export default class AdminOrganizationsController {
  constructor(
    private adminOrganizationService: AdminOrganizationService,
    private adminOrganizationManagementService: AdminOrganizationManagementService
  ) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminOrganizationService.normalizeFilters(request.qs())
    const props: AdminOrganizationsIndexProps = {
      organizations: await this.adminOrganizationService.search(filters),
      filters,
    }
    return inertia.render('admin/organizations/index', props)
  }

  async show({ inertia, i18n, params }: HttpContext) {
    const record = await this.adminOrganizationService.find(Number(params.id))
    const props: AdminOrganizationShowProps = {
      organization: toAdminOrganizationDetail(record, i18n),
    }
    return inertia.render('admin/organizations/show', props)
  }

  async transferOwnership(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminOwnershipTransferValidator)
    await this.adminOrganizationManagementService.transferOwnership(
      Number(ctx.params.id),
      input,
      this.#actor(ctx)
    )
    return this.#done(ctx, 'flash.admin.organizationManagement.ownershipTransferred')
  }

  async setAiQuotaOverride(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminAiQuotaOverrideValidator)
    await this.adminOrganizationManagementService.setAiQuotaOverride(
      Number(ctx.params.id),
      input,
      this.#actor(ctx)
    )
    return this.#done(ctx, 'flash.admin.organizationManagement.quotaOverrideSet')
  }

  async removeAiQuotaOverride(ctx: HttpContext) {
    await this.adminOrganizationManagementService.removeAiQuotaOverride(
      Number(ctx.params.id),
      this.#actor(ctx)
    )
    return this.#done(ctx, 'flash.admin.organizationManagement.quotaOverrideRemoved')
  }

  #done({ session, i18n, response }: HttpContext, key: `flash.${string}`) {
    session.flash('success', i18n.t(key))
    return response.redirect().back()
  }

  #actor({ auth, request }: HttpContext): PlatformAdminActor {
    return { userId: auth.getUserOrFail().id, ipAddress: request.ip() }
  }
}
