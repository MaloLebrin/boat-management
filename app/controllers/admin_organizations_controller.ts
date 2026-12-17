import AdminOrganizationService from '#services/admin_organization_service'
import { toAdminOrganizationDetail } from '#transformers/admin_organization_transformer'
import type { AdminOrganizationShowProps, AdminOrganizationsIndexProps } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : organisations clientes, en lecture seule (#1123).
 * Monté derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur.
 * Une organisation absente est une `DomainError` traduite par le handler.
 */
@inject()
export default class AdminOrganizationsController {
  constructor(private adminOrganizationService: AdminOrganizationService) {}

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
}
