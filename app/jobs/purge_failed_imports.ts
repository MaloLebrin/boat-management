import CsvImportQueueService from '#services/csv_import_queue_service'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

/**
 * Purge quotidienne des imports CSV en échec (#1365),
 * `CSV_IMPORT_FAILED_RETENTION_DAYS` jours après l'échec : ils gardent les
 * lignes du fichier d'un client, le temps que le support puisse relancer.
 */
@inject()
export default class PurgeFailedImports extends Job<Record<string, never>> {
  static options: JobOptions = {
    queue: 'default',
    maxRetries: 2,
  }

  constructor(private csvImportQueueService: CsvImportQueueService) {
    super()
  }

  async execute() {
    const deleted = await this.csvImportQueueService.purgeFailed()
    logger.info({ deleted }, 'PurgeFailedImports: purge complete')
  }

  async failed(error: Error) {
    logger.error({ error }, 'PurgeFailedImports: job failed')
  }
}
