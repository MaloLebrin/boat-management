import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import {
  emptyRawMetrics,
  finalizeMetrics,
  previousReportPeriod,
  reportMonths,
  resolveReportPeriod,
  splitRental,
} from '#shared/helpers/reporting'
import { APP_TIME_ZONE } from '#shared/constants/time_zone'
import { reportDelta } from '#shared/helpers/reporting_delta'

const TODAY = '2026-06-15'
const paris = (iso: string) => DateTime.fromISO(iso, { zone: APP_TIME_ZONE })

test.group('Reporting (#887) — périodes', () => {
  test('resolves each preset around today', ({ assert }) => {
    assert.deepInclude(resolveReportPeriod('month', TODAY), {
      from: '2026-06-01',
      to: '2026-06-30',
    })
    assert.deepInclude(resolveReportPeriod('quarter', TODAY), {
      from: '2026-04-01',
      to: '2026-06-30',
      days: 91,
    })
    assert.deepInclude(resolveReportPeriod('year', TODAY), {
      from: '2026-01-01',
      to: '2026-12-31',
      days: 365,
    })
    assert.deepInclude(resolveReportPeriod('rolling12', TODAY), {
      from: '2025-07-01',
      to: '2026-06-30',
    })
  })

  test('keeps a valid custom range and falls back to the month otherwise', ({ assert }) => {
    assert.deepEqual(
      resolveReportPeriod('custom', TODAY, { from: '2026-03-10', to: '2026-03-20' }),
      { preset: 'custom', from: '2026-03-10', to: '2026-03-20', days: 11 }
    )
    // Inversée, incomplète, invalide ou trop longue : mois courant.
    for (const custom of [
      { from: '2026-03-20', to: '2026-03-10' },
      { from: '2026-03-10' },
      { from: 'nope', to: '2026-03-10' },
      { from: '2020-01-01', to: '2026-01-01' },
    ]) {
      assert.deepInclude(resolveReportPeriod('custom', TODAY, custom), {
        preset: 'month',
        from: '2026-06-01',
      })
    }
  })

  test('previous period shifts presets by one step and custom ranges by their length', ({
    assert,
  }) => {
    assert.deepInclude(previousReportPeriod(resolveReportPeriod('month', '2026-03-15')), {
      from: '2026-02-01',
      to: '2026-02-28',
    })
    assert.deepInclude(previousReportPeriod(resolveReportPeriod('quarter', TODAY)), {
      from: '2026-01-01',
      to: '2026-03-31',
    })
    assert.deepInclude(previousReportPeriod(resolveReportPeriod('year', TODAY)), {
      from: '2025-01-01',
      to: '2025-12-31',
    })
    const custom = resolveReportPeriod('custom', TODAY, { from: '2026-03-10', to: '2026-03-20' })
    assert.deepInclude(previousReportPeriod(custom), {
      from: '2026-02-27',
      to: '2026-03-09',
      days: 11,
    })
  })

  test('lists the months covered by a period', ({ assert }) => {
    const period = resolveReportPeriod('custom', TODAY, { from: '2025-11-20', to: '2026-02-03' })
    assert.deepEqual(reportMonths(period), ['2025-11', '2025-12', '2026-01', '2026-02'])
  })
})

test.group('Reporting (#887) — prorata des locations', () => {
  test('splits a rental across months in proportion to the days', ({ assert }) => {
    const period = resolveReportPeriod('custom', TODAY, { from: '2026-05-01', to: '2026-06-30' })
    const slices = splitRental(paris('2026-05-27T00:00'), paris('2026-06-06T00:00'), 1000, period)

    assert.deepEqual(
      slices.map((s) => s.month),
      ['2026-05', '2026-06']
    )
    assert.equal(slices[0]!.days, 5)
    assert.equal(slices[0]!.revenue, 500)
    assert.equal(slices[1]!.revenue, 500)
  })

  test('clips a rental to the period', ({ assert }) => {
    const june = resolveReportPeriod('month', TODAY)
    const slices = splitRental(paris('2026-06-28T00:00'), paris('2026-07-08T00:00'), 1000, june)

    assert.lengthOf(slices, 1)
    assert.equal(slices[0]!.days, 3)
    assert.equal(slices[0]!.revenue, 300)
  })

  test('counts days without revenue when the price is unknown, nothing outside the period', ({
    assert,
  }) => {
    const june = resolveReportPeriod('month', TODAY)
    assert.equal(splitRental(paris('2026-06-01'), paris('2026-06-03'), null, june)[0]!.revenue, 0)
    assert.lengthOf(splitRental(paris('2026-07-01'), paris('2026-07-03'), 500, june), 0)
    assert.lengthOf(splitRental(paris('2026-06-03'), paris('2026-06-03'), 500, june), 0)
  })

  test('reads months in Paris whatever the zone of the instants', ({ assert }) => {
    const period = resolveReportPeriod('custom', TODAY, { from: '2026-12-01', to: '2027-01-31' })
    const slices = splitRental(
      DateTime.fromISO('2026-12-31T23:00:00Z', { zone: 'utc' }),
      DateTime.fromISO('2027-01-02T23:00:00Z', { zone: 'utc' }),
      1000,
      period
    )

    assert.deepEqual(slices, [{ month: '2027-01', days: 2, revenue: 1000 }])
  })

  test('counts civil days across both clock changes', ({ assert }) => {
    const year = resolveReportPeriod('year', TODAY)
    const days = (from: string, to: string) =>
      splitRental(paris(from), paris(to), 1000, year).map((s) => s.days)

    // Mois entiers : 743 h en mars, 745 h en octobre, mais 31 jours chacun.
    assert.deepEqual(days('2026-03-01', '2026-04-01'), [31])
    assert.deepEqual(days('2026-10-01', '2026-11-01'), [31])
    // De 10 h à 10 h le lendemain : 23 h ou 25 h, un jour de location.
    assert.closeTo(days('2026-03-28T10:00', '2026-03-29T10:00')[0]!, 1, 1e-9)
    assert.closeTo(days('2026-10-24T10:00', '2026-10-25T10:00')[0]!, 1, 1e-9)
  })

  test('keeps the full price of a rental held within the repeated hour', ({ assert }) => {
    const october = resolveReportPeriod('month', '2026-10-15')
    const slices = splitRental(
      DateTime.fromISO('2026-10-25T00:30:00Z'), // 2 h 30, heure d'été
      DateTime.fromISO('2026-10-25T01:15:00Z'), // 2 h 15, heure d'hiver
      90,
      october
    )

    assert.deepEqual(slices, [{ month: '2026-10', days: 0, revenue: 90 }])
  })
})

test.group('Reporting (#887) — indicateurs', () => {
  test('derives margin, occupancy and unit costs, never dividing by zero', ({ assert }) => {
    const raw = emptyRawMetrics()
    raw.costs.fuel = 300
    raw.costs.total = 300
    raw.rentalRevenue = 1000
    raw.rentalDays = 15
    raw.engineHours = 12

    const metrics = finalizeMetrics(raw, 2, 30)

    assert.equal(metrics.margin, 700)
    assert.equal(metrics.occupancyRate, 25)
    assert.equal(metrics.costPerRentalDay, 20)
    assert.equal(metrics.costPerEngineHour, 25)
    assert.isNull(metrics.costPerNauticalMile)
    assert.equal(finalizeMetrics(emptyRawMetrics(), 0, 30).occupancyRate, 0)
  })

  test('reports the change against the previous period', ({ assert }) => {
    assert.equal(reportDelta(150, 100), 50)
    assert.equal(reportDelta(50, 100), -50)
    assert.equal(reportDelta(-50, -100), 50)
    assert.isNull(reportDelta(100, 0))
  })
})
