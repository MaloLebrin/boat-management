import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import CsvImportQueueService from '#services/csv_import_queue_service'
import QueueDedupService from '#services/queue_dedup_service'
import type { ProcessCsvImportPayload } from '#shared/types/csv'
import { inject } from '@adonisjs/core'

/**
 * Joue un import CSV trop volumineux pour la requête HTTP (#934) : au-delà de
 * `CSV_IMPORT_ASYNC_THRESHOLD` lignes, le `confirm` passe l'attente à
 * `queued` et ce job l'exécute via `CsvImportQueueService.process`.
 */
@inject()
export default class ProcessCsvImport extends Job<ProcessCsvImportPayload> {
  static options: JobOptions = {
    queue: 'imports',
    // L'import est atomique, l'échec déjà notifié et l'attente passée `failed` :
    // le rejouer n'aurait plus de lignes à insérer et doublerait la
    // notification.
    maxRetries: 0,
  }

  constructor(
    private dedupService: QueueDedupService,
    private queueService: CsvImportQueueService
  ) {
    super()
  }

  static dedupKey(payload: { organizationId: number; pendingImportId: number }) {
    return `import:${payload.organizationId}:${payload.pendingImportId}`
  }

  async execute() {
    await this.dedupService.markRunning(this.payload.dedupKey)
    const error = await this.queueService.process(this.payload.pendingImportId)
    if (error) {
      await this.dedupService.markFailed(this.payload.dedupKey, error)
      return
    }
    await this.dedupService.markCompleted(this.payload.dedupKey)
  }

  async failed(error: Error) {
    await this.dedupService.markFailed(this.payload.dedupKey, error)
  }
}
