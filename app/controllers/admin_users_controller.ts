import AdminUserService from '#services/admin_user_service'
import AdminUserSupportService from '#services/admin_user_support_service'
import { toAdminUserDetail } from '#transformers/admin_user_transformer'
import type {
  AdminUserShowProps,
  AdminUsersIndexProps,
  PlatformAdminActor,
} from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : comptes utilisateurs (#1124) et actions de support
 * (#1135). Monté derrière `middleware.platformAdmin()` — 404 pour tout autre
 * visiteur. Les refus (compte absent, anonymisé, soi-même…) sont des
 * `DomainError` traduites par le handler ; chaque action est consignée au
 * journal des actions admin avec l'auteur et l'IP de la requête.
 */
@inject()
export default class AdminUsersController {
  constructor(
    private adminUserService: AdminUserService,
    private adminUserSupportService: AdminUserSupportService
  ) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminUserService.normalizeFilters(request.qs())
    const props: AdminUsersIndexProps = {
      users: await this.adminUserService.search(filters),
      filters,
    }
    return inertia.render('admin/users/index', props)
  }

  async show({ inertia, params, auth }: HttpContext) {
    const record = await this.adminUserService.find(Number(params.id))
    const props: AdminUserShowProps = {
      user: toAdminUserDetail(record, auth.getUserOrFail().id),
    }
    return inertia.render('admin/users/show', props)
  }

  /** Les confirmations se jouent côté écran, avant ces appels. */
  async revokeAccess(ctx: HttpContext) {
    await this.adminUserSupportService.revokeAccess(Number(ctx.params.id), this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.userAccessRevoked')
  }

  async sendVerificationEmail(ctx: HttpContext) {
    await this.adminUserSupportService.sendVerificationEmail(
      Number(ctx.params.id),
      this.#actor(ctx)
    )
    return this.#done(ctx, 'flash.admin.verificationEmailSent')
  }

  async sendPasswordReset(ctx: HttpContext) {
    await this.adminUserSupportService.sendPasswordReset(Number(ctx.params.id), this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.passwordResetSent')
  }

  async suspend(ctx: HttpContext) {
    await this.adminUserSupportService.suspend(Number(ctx.params.id), this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.userSuspended')
  }

  async unsuspend(ctx: HttpContext) {
    await this.adminUserSupportService.unsuspend(Number(ctx.params.id), this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.userUnsuspended')
  }

  #actor({ auth, request }: HttpContext): PlatformAdminActor {
    return { userId: auth.getUserOrFail().id, ipAddress: request.ip() }
  }

  #done({ session, i18n, response }: HttpContext, flashKey: `flash.${string}`) {
    session.flash('success', i18n.t(flashKey))
    return response.redirect().back()
  }
}
