import { QUEUE_FAILED_JOB_RETENTION_DAYS } from '#shared/constants/data_retention'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

/**
 * Historique de la queue gardé en base (#1159).
 *
 * `removeOnFail` (`config/queue.ts`) ne supprime les échecs trop vieux qu'au
 * moment où un nouveau job échoue dans la même file (`#pruneHistory` de
 * `@boringnode/queue`). Une file sans nouvel échec garderait donc les siens
 * indéfiniment, avec leur `payload` (destinataire, corps d'un e-mail). Cette
 * purge tient la promesse des `QUEUE_FAILED_JOB_RETENTION_DAYS` jours quoi
 * qu'il arrive.
 */
export default class QueueHistoryService {
  async purgeExpiredFailures(
    now: DateTime = DateTime.now(),
    retentionDays: number = QUEUE_FAILED_JOB_RETENTION_DAYS
  ): Promise<number> {
    const cutoff = now.minus({ days: retentionDays }).toMillis()
    const deleted: unknown = await db
      .from('queue_jobs')
      .where('status', 'failed')
      .where('finished_at', '<', cutoff)
      .delete()
    return Number(Array.isArray(deleted) ? (deleted[0] ?? 0) : (deleted ?? 0))
  }
}
