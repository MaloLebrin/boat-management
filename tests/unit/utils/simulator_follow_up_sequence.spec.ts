import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type { SimulatorFollowUpReminderInput } from '#shared/types/simulator'
import { followUpReminderState, simulatorFollowUpKey } from '#utils/simulator_follow_up_sequence'

const now = DateTime.fromISO('2026-12-29T10:00:00.000Z')

function state(over: Partial<SimulatorFollowUpReminderInput> = {}) {
  return followUpReminderState(
    {
      step: 'd3',
      keyStatus: 'pending',
      confirmedAt: now.minus({ days: 1 }),
      withdrawn: false,
      hasAccount: false,
      ...over,
    },
    now
  )
}

test.group("État d'une relance du simulateur (#1335)", () => {
  test('chaque statut de clé', ({ assert }) => {
    assert.equal(state({ keyStatus: null }), 'notScheduled')
    assert.equal(state({ keyStatus: 'pending' }), 'scheduled')
    assert.equal(state({ keyStatus: 'running' }), 'scheduled')
    assert.equal(state({ keyStatus: 'completed' }), 'sent')
    assert.equal(state({ keyStatus: 'failed' }), 'failed')
  })

  test('une relance abandonnée garde sa clé `pending` : non envoyée', ({ assert }) => {
    assert.equal(state({ withdrawn: true }), 'notSent')
    assert.equal(state({ hasAccount: true }), 'notSent')
  })

  test('sans raison connue, une relance trop en retard est non envoyée', ({ assert }) => {
    const confirmedAt = now.minus({ days: 5 })
    assert.equal(state({ step: 'd3', confirmedAt }), 'notSent')
    assert.equal(state({ step: 'd7', confirmedAt }), 'scheduled')
    // Le jour même, le worker peut encore l'envoyer.
    assert.equal(state({ confirmedAt: now.minus({ days: 3, hours: 2 }) }), 'scheduled')
  })

  test("une relance partie reste envoyée après le retrait de l'accord", ({ assert }) => {
    assert.equal(state({ keyStatus: 'completed', withdrawn: true, hasAccount: true }), 'sent')
  })

  test('une clé par étape et par accord', ({ assert }) => {
    assert.equal(simulatorFollowUpKey('d7', 'abc'), 'simulator-follow-up-d7:abc')
  })
})
