import AdminSimulatorLeadService from '#services/admin_simulator_lead_service'
import { buildCsv } from '#services/csv_export_service'
import { ADMIN_DASHBOARD_RECENT_DAYS } from '#shared/constants/admin'
import { contentDisposition } from '#shared/helpers/content_disposition'
import type { AdminSimulatorLeadsIndexProps } from '#shared/types/admin'
import {
  toAdminSimulatorLeadRow,
  toAdminSimulatorLeadsCsv,
} from '#transformers/admin_simulator_lead_transformer'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

/**
 * Back-office plateforme : leads du simulateur, en lecture seule, et leur export
 * CSV (#1335). Monté derrière `middleware.platformAdmin()` — 404 pour tout autre
 * visiteur.
 */
@inject()
export default class AdminSimulatorLeadsController {
  constructor(private adminSimulatorLeadService: AdminSimulatorLeadService) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminSimulatorLeadService.normalizeFilters(request.qs())
    const [overview, { records, meta }] = await Promise.all([
      this.adminSimulatorLeadService.overview(),
      this.adminSimulatorLeadService.search(filters),
    ])
    const props: AdminSimulatorLeadsIndexProps = {
      overview,
      leads: { data: records.map(toAdminSimulatorLeadRow), meta },
      // La page servie peut différer de la page demandée (au-delà de la dernière).
      filters: { ...filters, page: meta.currentPage },
      recentDays: ADMIN_DASHBOARD_RECENT_DAYS,
    }
    return inertia.render('admin/simulator_leads/index', props)
  }

  async export({ auth, request, response, i18n }: HttpContext) {
    const filters = this.adminSimulatorLeadService.normalizeFilters(request.qs())
    const leads = await this.adminSimulatorLeadService.export(filters, {
      userId: auth.getUserOrFail().id,
      ipAddress: request.ip(),
    })
    const { headers, rows } = toAdminSimulatorLeadsCsv(leads, i18n)
    const buffer = buildCsv(headers, rows)
    const filename = `simulator-leads_${DateTime.now().toISODate()}.csv`
    response.header('Content-Type', 'text/csv; charset=utf-8')
    response.header('Content-Disposition', contentDisposition(filename))
    response.header('Content-Length', String(buffer.length))
    return response.send(buffer)
  }
}
