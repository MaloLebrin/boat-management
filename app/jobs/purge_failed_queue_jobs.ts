import QueueHistoryService from '#services/queue_history_service'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Purge des jobs en échec au-delà de leur rétention (#1159).
 *
 * La queue ne supprime un vieil échec qu'au prochain échec de la même file :
 * ce passage quotidien garantit la durée annoncée, le `payload` d'un job
 * pouvant porter des données personnelles.
 */
@inject()
export default class PurgeFailedQueueJobs extends Job<Record<string, never>> {
  static options: JobOptions = {
    queue: 'default',
    maxRetries: 2,
  }

  constructor(private queueHistoryService: QueueHistoryService) {
    super()
  }

  async execute() {
    const deleted = await this.queueHistoryService.purgeExpiredFailures()
    logger.info({ deleted }, 'PurgeFailedQueueJobs: purge complete')
  }

  async failed(error: Error) {
    logger.error({ error }, 'PurgeFailedQueueJobs: job failed')
  }
}
