import AdminContactMessageService from '#services/admin_contact_message_service'
import { toAdminContactMessageDetail } from '#transformers/admin_contact_message_transformer'
import type {
  AdminContactMessageShowProps,
  AdminContactMessagesIndexProps,
} from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : messages du formulaire de contact, en lecture
 * seule (#1125). Monté derrière `middleware.platformAdmin()` — 404 pour tout
 * autre visiteur. Un message absent est une `DomainError` traduite par le handler.
 */
@inject()
export default class AdminContactMessagesController {
  constructor(private adminContactMessageService: AdminContactMessageService) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminContactMessageService.normalizeFilters(request.qs())
    const messages = await this.adminContactMessageService.search(filters)
    const props: AdminContactMessagesIndexProps = {
      messages,
      // La page servie peut différer de la page demandée (au-delà de la dernière).
      filters: { ...filters, page: messages.meta.currentPage },
    }
    return inertia.render('admin/contact_messages/index', props)
  }

  async show({ inertia, params }: HttpContext) {
    const message = await this.adminContactMessageService.find(String(params.id))
    const props: AdminContactMessageShowProps = {
      message: toAdminContactMessageDetail(message),
    }
    return inertia.render('admin/contact_messages/show', props)
  }
}
