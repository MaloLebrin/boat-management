import NotificationScanService from '#services/notification_scan_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import type { OrganizationJobPayload } from '#shared/types/queue'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/** Heure du cron (`start/scheduler.ts`), pour un job rejoué un autre jour que le sien. */
const CRON_HOUR = 7

/**
 * Scan de flotte d'une seule organisation (#1068), lancé par
 * `ScanFleetNotifications`. Le scan se fait au jour de la distribution
 * (`payload.day`) : rejoué après minuit, il annonce toujours les départs du
 * lendemain de **ce** jour-là.
 */
@inject()
export default class ScanFleetNotificationsForOrg extends Job<OrganizationJobPayload> {
  static options: JobOptions = {
    queue: 'default',
    maxRetries: 2,
  }

  constructor(
    private notificationScanService: NotificationScanService,
    private fanOutService: OrganizationJobFanOutService
  ) {
    super()
  }

  async execute() {
    const { organizationId, day, dedupKey } = this.payload
    const result = await this.fanOutService.run(dedupKey, () =>
      this.notificationScanService.run(
        organizationId,
        this.fanOutService.referenceTime(day, CRON_HOUR)
      )
    )
    logger.info({ organizationId, result }, 'ScanFleetNotificationsForOrg: run complete')
  }

  async failed(error: Error) {
    await this.fanOutService.fail(this.payload.dedupKey, error)
    logger.error(
      { err: error, organizationId: this.payload.organizationId },
      'ScanFleetNotificationsForOrg: job failed'
    )
  }
}
