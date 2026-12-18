import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import string from '@adonisjs/core/helpers/string'
import queueConfig from '#config/queue'

/**
 * Seuil des jobs « bloqués » (#1160).
 *
 * `@boringnode/queue` 0.5 ne rafraîchit pas `acquired_at` pendant qu'un job
 * tourne : un job qui dure plus que `stalledThreshold` est remis en file en
 * pleine exécution (double exécution), puis supprimé. Le seuil doit donc
 * rester au-dessus de la durée de tout job.
 */

const MIN_STALLED_THRESHOLD_MS = 10 * 60 * 1000
const JOBS_DIR = fileURLToPath(new URL('../../../app/jobs/', import.meta.url))

function toMs(duration: string | number | undefined): number {
  if (duration === undefined) return 0
  return string.milliseconds.parse(duration)
}

test.group('config/queue — jobs bloqués (#1160)', () => {
  test('le seuil dépasse la durée attendue des jobs longs (IA, imports, exports)', ({ assert }) => {
    assert.isAtLeast(toMs(queueConfig.worker?.stalledThreshold), MIN_STALLED_THRESHOLD_MS)
  })

  test('la vérification passe plus souvent que le seuil', ({ assert }) => {
    const interval = toMs(queueConfig.worker?.stalledInterval)
    assert.isAbove(interval, 0)
    assert.isBelow(interval, toMs(queueConfig.worker?.stalledThreshold))
  })

  test('aucun job ne déclare un timeout au-delà du seuil', ({ assert }) => {
    const threshold = toMs(queueConfig.worker?.stalledThreshold)
    const offenders = readdirSync(JOBS_DIR)
      .filter((file) => file.endsWith('.ts'))
      .flatMap((file) => {
        const source = readFileSync(`${JOBS_DIR}${file}`, 'utf-8')
        const match = source.match(/\btimeout:\s*'([^']+)'/)
        return match && toMs(match[1]) >= threshold ? [`${file} (${match[1]})`] : []
      })
    assert.deepEqual(offenders, [])
  })
})
