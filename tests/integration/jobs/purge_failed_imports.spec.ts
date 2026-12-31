import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import PendingImport from '#models/pending_import'
import PurgeFailedImports from '#jobs/purge_failed_imports'
import { UserFactory } from '#database/factories/user_factory'
import { CSV_IMPORT_FAILED_RETENTION_DAYS } from '#shared/constants/csv_import'

/**
 * Purge des imports CSV en échec — cron quotidien 01:45 (#1365). Seuls les
 * échecs s'effacent : une attente à confirmer ou en file appartient au client.
 *
 * Pas de `truncateDb()` : la suite `integration` tourne dans une transaction
 * globale ; chaque assertion porte sur les lignes du test.
 */

async function seed(status: PendingImport['status'], failedAt: DateTime | null) {
  const user = await UserFactory.create()
  return PendingImport.create({
    userId: user.id,
    organizationId: null,
    boatId: null,
    type: 'clients',
    rows: [],
    status,
    queuedAt: DateTime.now().minus({ days: 60 }),
    failedAt,
    failureReason: status === 'failed' ? 'unexpected' : null,
  })
}

test.group('PurgeFailedImports', () => {
  test('efface les échecs passé le délai, garde le reste', async ({ assert }) => {
    const now = DateTime.now()
    const limit = now.minus({ days: CSV_IMPORT_FAILED_RETENTION_DAYS })
    const old = await seed('failed', limit.minus({ minutes: 1 }))
    const recent = await seed('failed', limit.plus({ hours: 1 }))
    const waiting = await seed('awaiting_confirmation', null)
    const queued = await seed('queued', null)

    const job = await app.container.make(PurgeFailedImports)
    await job.execute()

    assert.isNull(await PendingImport.find(old.id))
    for (const kept of [recent, waiting, queued]) {
      assert.isNotNull(await PendingImport.find(kept.id))
    }
  })
})
