import AdminDataTransferRetryService from '#services/admin_data_transfer_retry_service'
import AdminDataTransferService from '#services/admin_data_transfer_service'
import { ADMIN_DATA_TRANSFERS_STALLED_MINUTES } from '#shared/constants/admin'
import type { AdminDataTransfersIndexProps } from '#shared/types/admin'
import { toAdminDataTransferRow } from '#transformers/admin_data_transfer_transformer'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : imports CSV et exports en arrière-plan, et leur
 * relance (#1365). Monté derrière `middleware.platformAdmin()` — 404 pour tout
 * autre visiteur. Une relance refusée est une `DomainError` traduite par le handler.
 */
@inject()
export default class AdminDataTransfersController {
  constructor(
    private transferService: AdminDataTransferService,
    private retryService: AdminDataTransferRetryService
  ) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.transferService.normalizeFilters(request.qs())
    const [summary, { records, meta }] = await Promise.all([
      this.transferService.summary(),
      this.transferService.search(filters),
    ])
    const props: AdminDataTransfersIndexProps = {
      summary,
      transfers: { data: records.map(toAdminDataTransferRow), meta },
      // La page servie peut différer de la page demandée (au-delà de la dernière).
      filters: { ...filters, page: meta.currentPage },
      stalledMinutes: ADMIN_DATA_TRANSFERS_STALLED_MINUTES,
    }
    return inertia.render('admin/data_transfers/index', props)
  }

  async retryImport({ auth, request, response, session, i18n, params }: HttpContext) {
    await this.retryService.retryImport(Number(params.id), {
      userId: auth.getUserOrFail().id,
      ipAddress: request.ip(),
    })
    session.flash('success', i18n.t('flash.admin.dataTransfers.importRetried'))
    return response.redirect().back()
  }

  async retryExport({ auth, request, response, session, i18n, params }: HttpContext) {
    await this.retryService.retryExport(Number(params.id), {
      userId: auth.getUserOrFail().id,
      ipAddress: request.ip(),
    })
    session.flash('success', i18n.t('flash.admin.dataTransfers.exportRetried'))
    return response.redirect().back()
  }
}
