import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { parisDay } from '#utils/paris_day'

test.group('parisDay', () => {
  test('rend le jour de Paris, pas celui du serveur en UTC', ({ assert }) => {
    // 23:30 UTC = 01:30 le lendemain à Paris en été, 00:30 en hiver.
    assert.equal(parisDay(DateTime.fromISO('2026-06-14T23:30:00Z')), '2026-06-15')
    assert.equal(parisDay(DateTime.fromISO('2026-12-31T23:30:00Z')), '2027-01-01')
    assert.equal(parisDay(DateTime.fromISO('2026-06-14T21:30:00Z')), '2026-06-14')
  })
})
