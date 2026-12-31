import AdminOrganizationSubscriptionService from '#services/admin_organization_subscription_service'
import {
  adminFreePeriodValidator,
  adminGrantedModuleValidator,
  adminPlanChangeValidator,
  adminSubscriptionOfferValidator,
} from '#validators/admin_organization'
import type { PlatformAdminActor } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Abonnement d'une organisation, depuis sa fiche du back-office : offrir un
 * abonnement, changer de plan, offrir des mois ou des modules. Monté derrière
 * `middleware.platformAdmin()`. Chaque refus est une `DomainError` traduite par
 * le handler ; la confirmation se joue côté écran.
 */
@inject()
export default class AdminOrganizationSubscriptionsController {
  constructor(private subscriptionService: AdminOrganizationSubscriptionService) {}

  async offer(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminSubscriptionOfferValidator)
    await this.subscriptionService.offer(Number(ctx.params.id), input, this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.organizationSubscription.offered')
  }

  async changePlan(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminPlanChangeValidator)
    await this.subscriptionService.changePlan(Number(ctx.params.id), input, this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.organizationSubscription.planChanged')
  }

  async grantFreePeriod(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminFreePeriodValidator)
    await this.subscriptionService.grantFreePeriod(Number(ctx.params.id), input, this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.organizationSubscription.freePeriodGranted')
  }

  async setGrantedModule(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminGrantedModuleValidator)
    await this.subscriptionService.setGrantedModule(Number(ctx.params.id), input, this.#actor(ctx))
    return this.#done(
      ctx,
      input.quantity > 0
        ? 'flash.admin.organizationSubscription.moduleGranted'
        : 'flash.admin.organizationSubscription.moduleRevoked'
    )
  }

  #done({ session, i18n, response }: HttpContext, key: `flash.${string}`) {
    session.flash('success', i18n.t(key))
    return response.redirect().back()
  }

  #actor({ auth, request }: HttpContext): PlatformAdminActor {
    return { userId: auth.getUserOrFail().id, ipAddress: request.ip() }
  }
}
