import NotificationScanService from '#services/notification_scan_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import type { OrganizationJobPayload } from '#shared/types/queue'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/** Scan de flotte d'une seule organisation (#1068), lancé par `ScanFleetNotifications`. */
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
    const { organizationId, dedupKey } = this.payload
    const result = await this.fanOutService.run(dedupKey, () =>
      this.notificationScanService.run(organizationId)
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
