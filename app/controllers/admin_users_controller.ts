import AdminUserService from '#services/admin_user_service'
import { toAdminUserDetail } from '#transformers/admin_user_transformer'
import type { AdminUserShowProps, AdminUsersIndexProps } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : comptes utilisateurs, en lecture seule (#1124).
 * Monté derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur.
 * Un compte absent est une `DomainError` traduite par le handler.
 */
@inject()
export default class AdminUsersController {
  constructor(private adminUserService: AdminUserService) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminUserService.normalizeFilters(request.qs())
    const props: AdminUsersIndexProps = {
      users: await this.adminUserService.search(filters),
      filters,
    }
    return inertia.render('admin/users/index', props)
  }

  async show({ inertia, params }: HttpContext) {
    const record = await this.adminUserService.find(Number(params.id))
    const props: AdminUserShowProps = { user: toAdminUserDetail(record) }
    return inertia.render('admin/users/show', props)
  }
}
