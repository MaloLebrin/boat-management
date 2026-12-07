import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { truncateDb } from '#tests/utils/db'
import QueueDedupKey, { QUEUE_DEDUP_KEY_STATUSES } from '#models/queue_dedup_key'
import QueueDedupService from '#services/queue_dedup_service'

/**
 * `enqueueUnique` dispatch après le commit de la clé (#1060).
 *
 * Le worker tourne sur une autre connexion. Quand le dispatch avait lieu dans
 * la transaction qui créait la clé, un worker rapide ne voyait pas encore la
 * ligne : ses `markRunning` / `markCompleted` ne touchaient rien, et la clé
 * restait `pending` pour toujours.
 *
 * Suite `functional` et non `integration` : la transaction globale de
 * `integration` partage une seule connexion, où une ligne non commitée reste
 * visible — le défaut y est invisible.
 */
test.group('QueueDedupService.enqueueUnique — dispatch après commit (#1060)', (group) => {
  group.each.setup(() => truncateDb())

  test('a worker running during dispatch sees the key and can complete it', async ({ assert }) => {
    const key = 'export:1060:commit'
    const dedup = await app.container.make(QueueDedupService)
    let seenByWorker: string | null = null

    await dedup.enqueueUnique({
      key,
      jobName: 'GenerateExport',
      queue: 'default',
      payload: { exportId: 1060 },
      // Ce que ferait un worker qui prend le job aussitôt, sur sa connexion.
      dispatch: async () => {
        const row = await QueueDedupKey.find(key)
        seenByWorker = row?.status ?? null
        await dedup.markRunning(key)
        await dedup.markCompleted(key)
      },
    })

    assert.equal(seenByWorker, QUEUE_DEDUP_KEY_STATUSES.PENDING)
    const row = await QueueDedupKey.findOrFail(key)
    assert.equal(row.status, QUEUE_DEDUP_KEY_STATUSES.COMPLETED)
  })
})
