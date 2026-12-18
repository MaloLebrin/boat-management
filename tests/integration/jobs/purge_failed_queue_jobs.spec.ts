import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import PurgeFailedQueueJobs from '#jobs/purge_failed_queue_jobs'
import QueueHistoryService from '#services/queue_history_service'
import { QUEUE_FAILED_JOB_RETENTION_DAYS } from '#shared/constants/data_retention'

/**
 * Purge des jobs en échec — cron quotidien 01:25 (#1159).
 *
 * `removeOnFail` n'élague les vieux échecs qu'au prochain échec de la même
 * file : sans cette purge, une file calme garderait indéfiniment des
 * `payload` qui peuvent porter des données personnelles.
 *
 * Pas de `truncateDb()` : la suite `integration` tourne dans une transaction
 * globale. Chaque test préfixe ses ids et n'asserte que sur les siens.
 */

const DAY_MS = 86_400_000

async function seedJob(id: string, status: string, finishedDaysAgo: number | null) {
  const now = Date.now()
  await db.table('queue_jobs').insert({
    id,
    queue: 'default',
    status,
    data: JSON.stringify({ id, name: 'SendEmail', payload: { to: 'someone@example.com' } }),
    score: status === 'pending' ? 5e13 + now : null,
    finished_at: finishedDaysAgo === null ? null : now - finishedDaysAgo * DAY_MS,
    error: status === 'failed' ? 'boom' : null,
  })
}

async function remainingIds(prefix: string): Promise<string[]> {
  const rows: { id: string }[] = await db
    .from('queue_jobs')
    .select('id')
    .where('id', 'like', `${prefix}%`)
    .orderBy('id', 'asc')
  return rows.map((row) => row.id)
}

test.group('PurgeFailedQueueJobs (cron 01:25)', () => {
  test('drops failures past the retention and keeps everything else', async ({ assert }) => {
    await seedJob('purge-a-failed-old', 'failed', QUEUE_FAILED_JOB_RETENTION_DAYS + 1)
    await seedJob('purge-a-failed-recent', 'failed', QUEUE_FAILED_JOB_RETENTION_DAYS - 1)
    await seedJob('purge-a-pending', 'pending', null)

    // Par le job, et non par le service : un `execute()` vidé de son corps
    // laisserait le service testé au vert et le cron sans effet.
    const job = await app.container.make(PurgeFailedQueueJobs)
    await job.execute()

    assert.deepEqual(await remainingIds('purge-a-'), ['purge-a-failed-recent', 'purge-a-pending'])
  })

  test('reports how many failures it removed and is idempotent', async ({ assert }) => {
    const service = await app.container.make(QueueHistoryService)
    await service.purgeExpiredFailures()

    await seedJob('purge-b-old-1', 'failed', QUEUE_FAILED_JOB_RETENTION_DAYS + 3)
    await seedJob('purge-b-old-2', 'failed', QUEUE_FAILED_JOB_RETENTION_DAYS + 90)
    await seedJob('purge-b-fresh', 'failed', 0)

    assert.equal(await service.purgeExpiredFailures(), 2)
    assert.deepEqual(await remainingIds('purge-b-'), ['purge-b-fresh'])
    assert.equal(await service.purgeExpiredFailures(), 0)
  })

  test('takes the cutoff from the given instant', async ({ assert }) => {
    await seedJob('purge-c-failed', 'failed', 2)
    const service = await app.container.make(QueueHistoryService)

    // Vu d'ici 15 jours, un échec d'il y a 2 jours a dépassé les 14 jours.
    await service.purgeExpiredFailures(DateTime.now().plus({ days: 15 }))

    assert.deepEqual(await remainingIds('purge-c-'), [])
  })
})
