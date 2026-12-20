import { test } from '@japa/runner'
import queueConfig from '#config/queue'
import {
  QUEUE_FAILED_JOB_RETENTION_COUNT,
  QUEUE_FAILED_JOB_RETENTION_DAYS,
} from '#shared/constants/data_retention'
import {
  QUEUE_PRIORITY_SCORE_MULTIPLIER,
  enqueuedAtFromScore,
  errorExcerpt,
  isQueueBacklogged,
  isScheduleLate,
  stalledBefore,
} from '#shared/helpers/queue_health'

/** Santé de la queue (#1159) : classement des tâches, files et jobs, en fonction de `now`. */

const NOW = Date.UTC(2026, 11, 19, 10, 0, 0)
const MINUTE = 60_000

test.group('queue_health — tâches planifiées en retard (#1159)', () => {
  test('en retard au-delà du seuil, pas au seuil exact', ({ assert }) => {
    assert.isTrue(isScheduleLate({ paused: false, nextRunAt: NOW - 16 * MINUTE }, NOW, 15))
    assert.isFalse(isScheduleLate({ paused: false, nextRunAt: NOW - 15 * MINUTE }, NOW, 15))
    assert.isFalse(isScheduleLate({ paused: false, nextRunAt: NOW - 5 * MINUTE }, NOW, 15))
  })

  test('un prochain passage futur n’est pas en retard', ({ assert }) => {
    assert.isFalse(isScheduleLate({ paused: false, nextRunAt: NOW + 60 * MINUTE }, NOW, 15))
  })

  test('une tâche en pause ou sans prochain passage n’est jamais en retard', ({ assert }) => {
    assert.isFalse(isScheduleLate({ paused: true, nextRunAt: NOW - 600 * MINUTE }, NOW, 15))
    assert.isFalse(isScheduleLate({ paused: false, nextRunAt: null }, NOW, 15))
  })
})

test.group('queue_health — files et jobs bloqués (#1159)', () => {
  test('le score rend l’horodatage de mise en file, quelle que soit la priorité', ({ assert }) => {
    const enqueuedAt = NOW - 20 * MINUTE
    assert.equal(enqueuedAtFromScore(5 * QUEUE_PRIORITY_SCORE_MULTIPLIER + enqueuedAt), enqueuedAt)
    assert.equal(enqueuedAtFromScore(1 * QUEUE_PRIORITY_SCORE_MULTIPLIER + enqueuedAt), enqueuedAt)
  })

  test('une file est engorgée quand son plus ancien job attend au-delà du seuil', ({ assert }) => {
    assert.isTrue(isQueueBacklogged(NOW - 16 * MINUTE, NOW, 15))
    assert.isFalse(isQueueBacklogged(NOW - 2 * MINUTE, NOW, 15))
    assert.isFalse(isQueueBacklogged(null, NOW, 15))
  })

  test('seuil des jobs bloqués : maintenant moins le retard toléré', ({ assert }) => {
    assert.equal(stalledBefore(NOW, 15), NOW - 15 * MINUTE)
  })
})

test.group('queue_health — message d’erreur (#1159)', () => {
  test('ramené à une ligne et tronqué', ({ assert }) => {
    assert.equal(errorExcerpt('  boom\n  at foo\tbar ', 100), 'boom at foo bar')
    assert.equal(errorExcerpt('abcdefghij', 5), 'abcd…')
    assert.equal(errorExcerpt('abcde', 5), 'abcde')
  })

  test('vide ou absent : null', ({ assert }) => {
    assert.isNull(errorExcerpt(null, 10))
    assert.isNull(errorExcerpt('   \n ', 10))
  })
})

test.group('queue — rétention des échecs (#1159)', () => {
  test('les échecs définitifs sont gardés 14 jours, 1 000 par file', ({ assert }) => {
    assert.deepEqual(queueConfig.defaultJobOptions?.removeOnFail, {
      age: `${QUEUE_FAILED_JOB_RETENTION_DAYS}d`,
      count: QUEUE_FAILED_JOB_RETENTION_COUNT,
    })
    assert.equal(QUEUE_FAILED_JOB_RETENTION_DAYS, 14)
    assert.isUndefined(queueConfig.defaultJobOptions?.removeOnComplete)
  })
})
