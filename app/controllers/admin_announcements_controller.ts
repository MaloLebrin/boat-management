import AdminAnnouncementService from '#services/admin_announcement_service'
import type {
  AdminAnnouncementEditProps,
  AdminAnnouncementsIndexProps,
  PlatformAdminActor,
} from '#shared/types/admin'
import { toAdminAnnouncementRow } from '#transformers/admin_announcement_transformer'
import {
  adminAnnouncementCreateValidator,
  adminAnnouncementUpdateValidator,
} from '#validators/admin_announcement'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : annonces affichées en bandeau dans l'app (#1364).
 * Monté derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur.
 */
@inject()
export default class AdminAnnouncementsController {
  constructor(private adminAnnouncementService: AdminAnnouncementService) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminAnnouncementService.normalizeFilters(request.qs())
    const page = await this.adminAnnouncementService.search(filters)
    const props: AdminAnnouncementsIndexProps = {
      announcements: {
        data: page.all().map((announcement) => toAdminAnnouncementRow(announcement)),
        meta: {
          total: page.total,
          perPage: page.perPage,
          currentPage: page.currentPage,
          lastPage: page.lastPage,
        },
      },
      // La page servie peut différer de la page demandée (au-delà de la dernière).
      filters: { ...filters, page: page.currentPage },
    }
    return inertia.render('admin/announcements/index', props)
  }

  async create({ inertia }: HttpContext) {
    return inertia.render('admin/announcements/create', {})
  }

  async store(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminAnnouncementCreateValidator)
    await this.adminAnnouncementService.create(input, this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.announcements.created')
  }

  async edit({ inertia, params }: HttpContext) {
    const announcement = await this.adminAnnouncementService.find(Number(params.id))
    const props: AdminAnnouncementEditProps = {
      announcement: toAdminAnnouncementRow(announcement),
    }
    return inertia.render('admin/announcements/edit', props)
  }

  async update(ctx: HttpContext) {
    const input = await ctx.request.validateUsing(adminAnnouncementUpdateValidator)
    await this.adminAnnouncementService.update(Number(ctx.params.id), input, this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.announcements.updated')
  }

  async destroy(ctx: HttpContext) {
    await this.adminAnnouncementService.delete(Number(ctx.params.id), this.#actor(ctx))
    return this.#done(ctx, 'flash.admin.announcements.deleted')
  }

  #done({ session, i18n, response }: HttpContext, key: `flash.${string}`) {
    session.flash('success', i18n.t(key))
    return response.redirect().toRoute('admin.announcements.index')
  }

  #actor({ auth, request }: HttpContext): PlatformAdminActor {
    return { userId: auth.getUserOrFail().id, ipAddress: request.ip() }
  }
}
