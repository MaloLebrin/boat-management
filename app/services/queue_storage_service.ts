import type { QueueStorageTables, QueueStorageUpgradeResult } from '#shared/types/queue'
import { KnexQueueSchemaService } from '@adonisjs/queue/drivers/knex_adapter'

type QueueKnexClient = ConstructorParameters<typeof KnexQueueSchemaService>[0]

export const DEFAULT_QUEUE_STORAGE_TABLES: QueueStorageTables = {
  jobsTable: 'queue_jobs',
  schedulesTable: 'queue_schedules',
}

/**
 * Stockage de la queue au format de `@boringnode/queue` 0.10 (#1165) : les
 * étapes de `node ace queue:migrate` pour PostgreSQL, jouées par la migration
 * `upgrade_queue_storage`.
 *
 * - `queue_schedules` : dates converties de `timestamptz` en epoch ms
 *   (`bigint`). Un worker 0.10 ne traite aucun job tant que la table n'est pas
 *   convertie. `timestamptz` porte son fuseau : le `timezone` passé ne sert
 *   qu'aux colonnes sans fuseau, que ce schéma n'a pas.
 * - `queue_jobs` : colonnes de déduplication et index unique `(queue, dedup_id)`.
 *
 * Chaque étape vérifie si elle est nécessaire : sur des tables déjà au
 * format, rien ne change.
 */
export default class QueueStorageService {
  async upgrade(
    client: QueueKnexClient,
    tables: QueueStorageTables = DEFAULT_QUEUE_STORAGE_TABLES
  ): Promise<QueueStorageUpgradeResult> {
    const schema = new KnexQueueSchemaService(client)

    const scheduleDatesConverted = await schema.needsScheduleDatesMigration(tables.schedulesTable)
    if (scheduleDatesConverted) {
      await schema.migrateScheduleDates(tables.schedulesTable, { timezone: 'UTC' })
    }
    await schema.addDedupColumns(tables.jobsTable)

    return { scheduleDatesConverted }
  }
}
