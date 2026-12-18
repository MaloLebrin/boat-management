import AdminOrganizationCreationService from '#services/admin_organization_creation_service'
import AdminOrganizationManagementService from '#services/admin_organization_management_service'
import AdminOrganizationService from '#services/admin_organization_service'
import { toAdminOrganizationDetail } from '#transformers/admin_organization_transformer'
import {
  adminAiQuotaOverrideValidator,
  adminOrganizationCreateValidator,
  adminOwnerInvitationValidator,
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
 * transfert de propriété, surcharge temporaire du quota IA (#1140) — et leur
 * création, avec l'invitation de leur responsable (#1152). Monté
 * derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur. Une
 * organisation absente ou un garde-fou refusé est une `DomainError` traduite
 * par le handler. Chaque action est consignée au journal des actions admin ;
 * la confirmation se joue côté écran.
 */
@inject()
export default class AdminOrganizationsController {
  constructor(
    private adminOrganizationService: AdminOrganizationService,
    private adminOrganizationManagementService: AdminOrganizationManagementService,
    private adminOrganizationCreationService: AdminOrganizationCreationService
  ) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminOrganizationService.normalizeFilters(request.qs())
    const props: AdminOrganizationsIndexProps = {
      organizations: await this.adminOrganizationService.search(filters),
      filters,
    }
    return inertia.render('admin/organizations/index', props)
  }

  /** Formulaire de création (#1152) : il ne sert aucune donnée. */
  async create({ inertia }: HttpContext) {
    return inertia.render('admin/organizations/create', {})
  }

  /** Crée l'organisation, invite son responsable, puis ouvre sa fiche. */
  async store(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminOrganizationCreateValidator)
    const organization = await this.adminOrganizationCreationService.create(input, this.#actor(ctx))
    ctx.session.flash(
      'success',
      ctx.i18n.t('flash.admin.organizationCreation.created', { email: input.email })
    )
    return ctx.response.redirect().toRoute('admin.organizations.show', { id: organization.id })
  }

  /** (Ré)invite le responsable d'une organisation encore sans membre (#1152). */
  async inviteOwner(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminOwnerInvitationValidator)
    await this.adminOrganizationCreationService.inviteOwner(
      Number(ctx.params.id),
      input,
      this.#actor(ctx)
    )
    ctx.session.flash(
      'success',
      ctx.i18n.t('flash.admin.organizationCreation.invitationSent', { email: input.email })
    )
    return ctx.response.redirect().back()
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
