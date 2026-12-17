import AdminDashboardService from '#services/admin_dashboard_service'
import { toAdminRecentOrganization } from '#transformers/admin_dashboard_transformer'
import { ADMIN_DASHBOARD_RECENT_DAYS } from '#shared/constants/admin'
import type { AdminDashboardProps } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Accueil du back-office plateforme `/admin` (#1121). Monté derrière
 * `middleware.platformAdmin()` — 404 pour tout autre visiteur.
 */
@inject()
export default class AdminDashboardController {
  constructor(private adminDashboardService: AdminDashboardService) {}

  async index({ inertia }: HttpContext) {
    const [overview, recentOrganizations] = await Promise.all([
      this.adminDashboardService.overview(),
      this.adminDashboardService.recentOrganizations(),
    ])
    const props: AdminDashboardProps = {
      overview,
      recentOrganizations: recentOrganizations.map(toAdminRecentOrganization),
      recentDays: ADMIN_DASHBOARD_RECENT_DAYS,
    }
    return inertia.render('admin/dashboard', props)
  }
}
