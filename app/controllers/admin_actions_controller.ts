import PlatformAdminActionService from '#services/platform_admin_action_service'
import { toAdminActionRow } from '#transformers/admin_action_transformer'
import type { AdminActionsIndexProps } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : journal des actions admin, en lecture seule
 * (#1127). Monté derrière `middleware.platformAdmin()` — 404 pour tout autre
 * visiteur.
 */
@inject()
export default class AdminActionsController {
  constructor(private platformAdminActionService: PlatformAdminActionService) {}

  async index({ inertia, request, i18n }: HttpContext) {
    const filters = this.platformAdminActionService.normalizeFilters(request.qs())
    const [page, admins, organizations] = await Promise.all([
      this.platformAdminActionService.search(filters),
      this.platformAdminActionService.adminOptions(),
      this.platformAdminActionService.organizationOptions(),
    ])
    const props: AdminActionsIndexProps = {
      actions: {
        data: page.records.map((record) => toAdminActionRow(record, i18n)),
        meta: page.meta,
      },
      // La page servie peut différer de la page demandée (au-delà de la dernière).
      filters: { ...filters, page: page.meta.currentPage },
      admins,
      organizations,
    }
    return inertia.render('admin/actions/index', props)
  }
}
