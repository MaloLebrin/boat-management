import { test } from '@japa/runner'
import {
  defaultFleetReservationsSince,
  olderFleetReservationsSince,
  parseFleetReservationsSince,
} from '#shared/helpers/fleet_reservations_window'

test.group('fleet reservations window (#1069)', () => {
  test('the default window starts on the first day of the month six months back', ({ assert }) => {
    assert.equal(defaultFleetReservationsSince(new Date('2026-12-08T10:00:00Z')), '2026-06-01')
    assert.equal(defaultFleetReservationsSince(new Date('2026-03-31T23:00:00Z')), '2025-09-01')
  })

  test('"show older" steps the window six months further back', ({ assert }) => {
    assert.equal(olderFleetReservationsSince('2026-06-01'), '2025-12-01')
    assert.equal(olderFleetReservationsSince('2026-02-15'), '2025-08-01')
  })

  test('only a real YYYY-MM-DD day is accepted from the URL', ({ assert }) => {
    assert.equal(parseFleetReservationsSince('2025-01-31'), '2025-01-31')
    assert.isNull(parseFleetReservationsSince('2025-02-30'))
    assert.isNull(parseFleetReservationsSince('2025-1-01'))
    assert.isNull(parseFleetReservationsSince('yesterday'))
    assert.isNull(parseFleetReservationsSince(undefined))
    assert.isNull(parseFleetReservationsSince(['2025-01-01']))
  })

  test('years before 1970 are refused (Postgres year 0, Date.UTC 0-99)', ({ assert }) => {
    assert.isNull(parseFleetReservationsSince('0000-01-01'))
    assert.isNull(parseFleetReservationsSince('0050-06-01'))
    assert.isNull(parseFleetReservationsSince('1969-12-31'))
    assert.equal(parseFleetReservationsSince('1970-01-01'), '1970-01-01')
  })

  test('"show older" never goes below the oldest accepted bound', ({ assert }) => {
    assert.equal(olderFleetReservationsSince('1970-03-01'), '1970-01-01')
    assert.equal(olderFleetReservationsSince('1970-01-01'), '1970-01-01')
  })
})
