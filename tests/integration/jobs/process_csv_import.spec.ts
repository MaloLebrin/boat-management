import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { BoatFactory } from '#database/factories/boat_factory'
import ProcessCsvImport from '#jobs/process_csv_import'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import PendingImport from '#models/pending_import'
import QueueDedupKey, { QUEUE_DEDUP_KEY_STATUSES } from '#models/queue_dedup_key'
import type User from '#models/user'
import type { MaintenanceImportRow } from '#shared/types/csv'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'

/**
 * Le job de l'import CSV en arrière-plan (#934) : il joue l'attente `queued`
 * et tient sa clé de déduplication — `completed` après un import,
 * `failed` (sans relance, `maxRetries: 0`) après un échec déjà notifié.
 */

const ROW: MaintenanceImportRow = {
  performedAt: '2026-01-15',
  title: 'Contrôle de coque',
  subject: 'hull',
  notes: null,
  engineCaption: null,
  sailCaption: null,
  cost: null,
}

async function queuedPending(user: User, boatId: number) {
  return PendingImport.create({
    userId: user.id,
    boatId,
    type: 'maintenance',
    rows: [ROW],
    status: 'queued',
    queuedAt: DateTime.now(),
  })
}

async function dedupKeyFor(user: User, pendingImportId: number) {
  const key = ProcessCsvImport.dedupKey({
    organizationId: user.organizationId!,
    pendingImportId,
  })
  await QueueDedupKey.create({
    key,
    jobName: ProcessCsvImport.name,
    queue: 'imports',
    status: QUEUE_DEDUP_KEY_STATUSES.PENDING,
    queueJobId: null,
    payloadHash: 'test',
    completedAt: null,
    lastError: null,
  })
  return key
}

// Pas de `truncateDb()` : la suite `integration` enveloppe chaque test dans
// une transaction globale.
test.group('ProcessCsvImport (#934)', () => {
  test('importe les lignes en file et termine sa clé', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedPending(user, boat.id)
    const dedupKey = await dedupKeyFor(user, pending.id)

    // File synchrone en test : le job s'exécute dans le `dispatch`.
    await ProcessCsvImport.dispatch({ pendingImportId: pending.id, dedupKey })

    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 1)
    const key = await QueueDedupKey.findByOrFail('key', dedupKey)
    assert.equal(key.status, QUEUE_DEDUP_KEY_STATUSES.COMPLETED)
  })

  test('un import refusé marque sa clé en échec, sans lever', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedPending(user, boat.id)
    const dedupKey = await dedupKeyFor(user, pending.id)

    await user.load('organization')
    user.organization.plan = 'pro'
    await user.organization.save()

    await ProcessCsvImport.dispatch({ pendingImportId: pending.id, dedupKey })

    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)
    const key = await QueueDedupKey.findByOrFail('key', dedupKey)
    assert.equal(key.status, QUEUE_DEDUP_KEY_STATUSES.FAILED)
    assert.include(key.lastError ?? '', 'Quota exceeded')
  })
})
