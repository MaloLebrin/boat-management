import AdminJobService from '#services/admin_job_service'
import { ADMIN_JOBS_LATE_MINUTES, ADMIN_JOBS_RECENT_FAILURE_HOURS } from '#shared/constants/admin'
import { QUEUE_FAILED_JOB_RETENTION_DAYS } from '#shared/constants/data_retention'
import type { AdminJobsIndexProps } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

/**
 * Santé des jobs du back-office plateforme (#1159), en lecture seule. Monté
 * derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur.
 */
@inject()
export default class AdminJobsController {
  constructor(private adminJobService: AdminJobService) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminJobService.normalizeFilters(request.qs())
    const now = DateTime.now()
    const [schedules, queues, stalled, failed, facets] = await Promise.all([
      this.adminJobService.schedules(now),
      this.adminJobService.queues(now),
      this.adminJobService.stalled(now),
      this.adminJobService.failed(filters),
      this.adminJobService.facets(),
    ])
    const props: AdminJobsIndexProps = {
      schedules,
      queues,
      stalled,
      failed,
      facets,
      filters,
      lateMinutes: ADMIN_JOBS_LATE_MINUTES,
      recentFailureHours: ADMIN_JOBS_RECENT_FAILURE_HOURS,
      failedRetentionDays: QUEUE_FAILED_JOB_RETENTION_DAYS,
    }
    return inertia.render('admin/jobs/index', props)
  }
}
