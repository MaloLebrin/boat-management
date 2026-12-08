import ScanFleetNotificationsForOrg from '#jobs/scan_fleet_notifications_for_org'
import NotificationScanService from '#services/notification_scan_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Scan de flotte quotidien — distribution (#1068) : un
 * `ScanFleetNotificationsForOrg` par organisation, clé
 * `scan_fleet_notifications:org:<id>:<jour>`. Rejouer ce job ne relance que
 * les organisations pas encore distribuées ce jour-là, ou en échec.
 */
@inject()
export default class ScanFleetNotifications extends Job<Record<string, never>> {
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
    const result = await this.fanOutService.dispatch({
      jobKey: 'scan_fleet_notifications',
      jobName: 'ScanFleetNotificationsForOrg',
      queue: ScanFleetNotificationsForOrg.options.queue ?? 'default',
      day: this.fanOutService.today(),
      organizationIds: await this.notificationScanService.organizationIds(),
      dispatch: async (payload) => {
        await ScanFleetNotificationsForOrg.dispatch(payload)
      },
    })
    logger.info(result, 'ScanFleetNotifications: organizations dispatched')
  }

  async failed(error: Error) {
    logger.error({ error }, 'ScanFleetNotifications: job failed')
  }
}
