import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Chaque queue d'un job est servie par un worker de production (#1068).
 *
 * `queue:work` sans `--queue` ne traite que `default` : un job posé sur une
 * queue qu'aucun service de `docker-compose.prod.yml` n'écoute ne s'exécute
 * jamais, sans erreur nulle part. Comme les autres gardes d'hygiène, celle-ci
 * relit le disque plutôt que d'importer une liste depuis le code surveillé.
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

function jobQueues(): Map<string, string[]> {
  const dir = join(ROOT, 'app/jobs')
  const queues = new Map<string, string[]>()
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.ts'))) {
    const source = readFileSync(join(dir, file), 'utf8')
    for (const [, queue] of source.matchAll(/queue: '([\w-]+)'/g)) {
      queues.set(queue, [...(queues.get(queue) ?? []), file])
    }
  }
  return queues
}

/** `--queue=a,b` et `--concurrency=n` de chaque commande `queue:work` du compose de prod. */
function workers(): Array<{ queues: string[]; concurrency: number | null }> {
  const compose = readFileSync(join(ROOT, 'docker-compose.prod.yml'), 'utf8')
  return [...compose.matchAll(/command: \[([^\]]*'queue:work'[^\]]*)\]/g)].map(([, args]) => ({
    queues: /--queue=([\w,-]+)/.exec(args)?.[1].split(',') ?? ['default'],
    concurrency: Number(/--concurrency=(\d+)/.exec(args)?.[1]) || null,
  }))
}

test.group('Hygiene — every job queue is served in production', () => {
  test('the discovery still finds jobs and workers', ({ assert }) => {
    assert.isAbove(jobQueues().size, 5)
    assert.isAtLeast(workers().length, 3)
  })

  test('every queue used by a job has a worker', ({ assert }) => {
    const served = new Set(workers().flatMap((worker) => worker.queues))
    const orphans = [...jobQueues()]
      .filter(([queue]) => !served.has(queue))
      .map(([queue, files]) => `${queue} (${files.join(', ')})`)

    assert.deepEqual(orphans, [], `queues sans worker : ${orphans.join(' ; ')}`)
  })

  test('ai_batch runs alone, one job at a time', ({ assert }) => {
    // Les suggestions planifiées passent une organisation à la fois : c'est ce
    // qui borne les appels Mistral simultanés et rend le plafond quotidien sans
    // course. Partager le worker de `ai` prendrait les places de l'assistant.
    const batch = workers().filter((worker) => worker.queues.includes('ai_batch'))
    assert.lengthOf(batch, 1)
    assert.deepEqual(batch[0].queues, ['ai_batch'])
    assert.equal(batch[0].concurrency, 1)
  })
})
