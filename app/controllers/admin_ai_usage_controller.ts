import AdminAiUsageService from '#services/admin_ai_usage_service'
import type { AdminAiUsageIndexProps } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : consommation IA, en lecture seule (#1126). Monté
 * derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur. Un
 * mois refusé est une `DomainError` traduite par le handler.
 */
@inject()
export default class AdminAiUsageController {
  constructor(private adminAiUsageService: AdminAiUsageService) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminAiUsageService.normalizeFilters(request.qs())
    const [organizationTokens, organizations, publicUsage, history] = await Promise.all([
      this.adminAiUsageService.organizationTokens(filters.month),
      this.adminAiUsageService.organizations(filters),
      this.adminAiUsageService.publicUsage(filters.month),
      this.adminAiUsageService.history(filters.month),
    ])
    const features = await this.adminAiUsageService.features(filters.month, organizationTokens)
    const props: AdminAiUsageIndexProps = {
      // La page servie peut différer de la page demandée (au-delà de la dernière).
      filters: { ...filters, page: organizations.meta.currentPage },
      months: this.adminAiUsageService.months(),
      organizationTokens: organizationTokens.used,
      organizationByokTokens: organizationTokens.byokUsed,
      organizations,
      features,
      public: publicUsage,
      history,
    }
    return inertia.render('admin/ai_usage/index', props)
  }
}
