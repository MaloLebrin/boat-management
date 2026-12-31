import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { parisDay } from '#utils/paris_day'

test.group('parisDay', () => {
  test("rend le jour de Paris, pas celui du fuseau de l'instant", ({ assert }) => {
    // `setZone` garde l'instant en UTC : sans lui, Luxon le convertirait dans le
    // fuseau du process (Paris, #1356) et la conversion ne serait plus testée.
    const utc = (iso: string) => DateTime.fromISO(iso, { setZone: true })
    assert.equal(utc('2026-06-14T23:30:00Z').toISODate(), '2026-06-14')

    // 23:30 UTC = 01:30 le lendemain à Paris en été, 00:30 en hiver.
    assert.equal(parisDay(utc('2026-06-14T23:30:00Z')), '2026-06-15')
    assert.equal(parisDay(utc('2026-12-31T23:30:00Z')), '2027-01-01')
    assert.equal(parisDay(utc('2026-06-14T21:30:00Z')), '2026-06-14')
  })
})
