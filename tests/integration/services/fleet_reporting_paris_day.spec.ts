import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import FleetReportingService from '#services/fleet_reporting_service'
import { UserFactory } from '#database/factories/user_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'

/**
 * La session PostgreSQL est en UTC, l'application à l'heure de Paris. Les
 * instants sont écrits en UTC pour rester fixes, quel que soit le jour où la
 * suite tourne.
 */
async function seedBoat() {
  const user = await UserFactory.with('organization').create()
  const organizationId = user.organizationId!
  const boat = await BoatFactory.merge({ organizationId }).create()
  return { organizationId, boat }
}

async function reportFor(
  organizationId: number,
  boat: { id: number; name: string },
  from: string,
  to: string
) {
  const service = await app.container.make(FleetReportingService)
  return service.getReport(
    organizationId,
    [{ id: boat.id, name: boat.name }],
    { preset: 'custom', from, to },
    DateTime.fromISO('2026-06-15T12:00:00Z')
  )
}

test.group('FleetReportingService — périodes au jour de Paris', () => {
  test('trip {title}')
    .with([
      {
        title: 'leaving at 00:30 in Paris on January 1st counts in the new year',
        departedAt: '2026-12-31T23:30:00Z',
        before: ['2026-12-01', '2026-12-31'],
        after: ['2027-01-01', '2027-01-31'],
        expected: [0, 20],
      },
      {
        title: 'leaving at 23:30 in Paris on December 31st stays in the old year',
        departedAt: '2026-12-31T22:30:00Z',
        before: ['2026-12-01', '2026-12-31'],
        after: ['2027-01-01', '2027-01-31'],
        expected: [20, 0],
      },
      {
        title: 'leaving at 00:30 in Paris on February 1st (winter time) counts in February',
        departedAt: '2026-01-31T23:30:00Z',
        before: ['2026-01-01', '2026-01-31'],
        after: ['2026-02-01', '2026-02-28'],
        expected: [0, 20],
      },
      {
        title: 'leaving at 00:30 in Paris on July 1st (summer time) counts in July',
        departedAt: '2026-06-30T22:30:00Z',
        before: ['2026-06-01', '2026-06-30'],
        after: ['2026-07-01', '2026-07-31'],
        expected: [0, 20],
      },
      {
        title: 'leaving at 23:30 in Paris on June 30th (summer time) stays in June',
        departedAt: '2026-06-30T21:30:00Z',
        before: ['2026-06-01', '2026-06-30'],
        after: ['2026-07-01', '2026-07-31'],
        expected: [20, 0],
      },
    ])
    .run(async ({ assert }, { departedAt, before, after, expected }) => {
      const { organizationId, boat } = await seedBoat()
      await NavigationLogFactory.merge({
        organizationId,
        boatId: boat.id,
        status: 'completed',
        departedAt: DateTime.fromISO(departedAt),
        arrivedAt: DateTime.fromISO(departedAt).plus({ hours: 6 }),
        distanceNm: '20.0',
      }).create()

      const first = await reportFor(organizationId, boat, before[0]!, before[1]!)
      const second = await reportFor(organizationId, boat, after[0]!, after[1]!)

      assert.deepEqual([first.totals.distanceNm, second.totals.distanceNm], expected)
    })

  test('rental {title}')
    .with([
      {
        title: 'starting at midnight in Paris on January 1st belongs to the new year only',
        startsAt: '2026-12-31T23:00:00Z',
        endsAt: '2027-01-02T23:00:00Z',
        from: '2026-12-01',
        to: '2027-01-31',
        expected: [
          { month: '2026-12', days: 0, revenue: 0 },
          { month: '2027-01', days: 2, revenue: 1000 },
        ],
      },
      {
        title: 'starting at midnight in Paris on July 1st (summer time) belongs to July only',
        startsAt: '2026-06-30T22:00:00Z',
        endsAt: '2026-07-04T22:00:00Z',
        from: '2026-06-01',
        to: '2026-07-31',
        expected: [
          { month: '2026-06', days: 0, revenue: 0 },
          { month: '2026-07', days: 4, revenue: 1000 },
        ],
      },
      {
        title: 'ending at midnight in Paris after January 31st (winter time) stays in January',
        startsAt: '2026-01-29T23:00:00Z',
        endsAt: '2026-01-31T23:00:00Z',
        from: '2026-01-01',
        to: '2026-02-28',
        expected: [
          { month: '2026-01', days: 2, revenue: 1000 },
          { month: '2026-02', days: 0, revenue: 0 },
        ],
      },
      {
        title: 'covering March and April counts whole days across the clock change',
        startsAt: '2026-02-28T23:00:00Z',
        endsAt: '2026-04-30T22:00:00Z',
        from: '2026-03-01',
        to: '2026-04-30',
        expected: [
          { month: '2026-03', days: 31, revenue: 508.2 },
          { month: '2026-04', days: 30, revenue: 491.8 },
        ],
      },
    ])
    .run(async ({ assert }, { startsAt, endsAt, from, to, expected }) => {
      const { organizationId, boat } = await seedBoat()
      await BoatReservationFactory.merge({
        organizationId,
        boatId: boat.id,
        status: 'confirmed',
        startsAt: DateTime.fromISO(startsAt),
        endsAt: DateTime.fromISO(endsAt),
        totalPrice: '1000.00',
      }).create()

      // Série mensuelle d'un rapport qui couvre les deux mois.
      const whole = await reportFor(organizationId, boat, from, to)
      assert.deepEqual(
        whole.monthly.map(({ month, rentalRevenue }) => ({ month, rentalRevenue })),
        expected.map(({ month, revenue }) => ({ month, rentalRevenue: revenue }))
      )

      // Et chaque mois demandé seul : bornes SQL et prorata disent la même chose.
      for (const { month, days, revenue } of expected) {
        const end = DateTime.fromISO(`${month}-01`).endOf('month').toISODate()!
        const report = await reportFor(organizationId, boat, `${month}-01`, end)
        assert.equal(report.totals.rentalDays, days)
        assert.equal(report.totals.rentalRevenue, revenue)
      }
    })
})
