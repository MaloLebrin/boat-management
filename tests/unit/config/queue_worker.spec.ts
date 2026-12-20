import { test } from '@japa/runner'
import string from '@adonisjs/core/helpers/string'
import queueConfig from '#config/queue'

/**
 * Détection des workers tombés (#1160, #1165).
 *
 * Depuis `@boringnode/queue` 0.6, le worker renouvelle le bail de ses jobs en
 * cours toutes les `stalledThreshold / 2` : le seuil n'est plus une durée
 * maximale de job, seulement le délai au bout duquel le job d'un worker tombé
 * est repris. Trop court, un heartbeat manqué rejouerait un job vivant ; trop
 * long, la reprise après un crash traîne.
 */

function toMs(duration: string | number | undefined): number {
  if (duration === undefined) return 0
  return string.milliseconds.parse(duration)
}

const threshold = toMs(queueConfig.worker?.stalledThreshold)
const interval = toMs(queueConfig.worker?.stalledInterval)

test.group('config/queue — workers tombés (#1165)', () => {
  test('le seuil tolère une minute de boucle bloquée sans dépasser cinq minutes', ({ assert }) => {
    // Heartbeat toutes les `threshold / 2` : sous deux minutes, un traitement
    // synchrone d'une trentaine de secondes suffirait à rejouer un job vivant.
    assert.isAtLeast(threshold, 2 * 60_000)
    assert.isAtMost(threshold, 5 * 60_000)
  })

  test('la recherche des jobs abandonnés passe au moins une fois par seuil', ({ assert }) => {
    assert.isAbove(interval, 0)
    assert.isAtMost(interval, threshold)
  })

  test('un job bloqué deux fois passe en échec au lieu de tourner en boucle', ({ assert }) => {
    assert.equal(queueConfig.worker?.maxStalledCount ?? 1, 1)
  })
})
