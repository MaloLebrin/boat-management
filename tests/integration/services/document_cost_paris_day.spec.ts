import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import BudgetService from '#services/budget_service'
import FleetReportingService from '#services/fleet_reporting_service'
import { UserFactory } from '#database/factories/user_factory'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatDocumentFactory } from '#database/factories/boat_document_factory'

/**
 * #1369 : la session PostgreSQL est en UTC, l'application à l'heure de Paris.
 * Les instants sont écrits en UTC pour rester fixes, quel que soit le jour où
 * la suite tourne.
 */
const CASES = [
  {
    title: 'created at 00:30 in Paris on January 1st counts in the new year',
    createdAt: '2026-12-31T23:30:00Z',
    issuedAt: null,
    expected: '2027-01',
  },
  {
    title: 'created at 23:30 in Paris on December 31st stays in the old year',
    createdAt: '2026-12-31T22:30:00Z',
    issuedAt: null,
    expected: '2026-12',
  },
  {
    title: 'created at 01:30 in Paris on July 1st (summer time) counts in July',
    createdAt: '2026-06-30T23:30:00Z',
    issuedAt: null,
    expected: '2026-07',
  },
  {
    title: 'issued on January 1st is not shifted and wins over the creation date',
    createdAt: '2026-06-15T12:00:00Z',
    issuedAt: '2027-01-01',
    expected: '2027-01',
  },
  {
    title: 'issued on December 31st is not shifted either',
    createdAt: '2027-01-15T12:00:00Z',
    issuedAt: '2026-12-31',
    expected: '2026-12',
  },
]

async function seedDocument(createdAt: string, issuedAt: string | null) {
  const user = await UserFactory.with('organization').create()
  const organizationId = user.organizationId!
  const boat = await BoatFactory.merge({ organizationId }).create()
  await BoatDocumentFactory.merge({
    boatId: boat.id,
    organizationId,
    cost: '150.00',
    issuedAt: issuedAt ? DateTime.fromISO(issuedAt) : null,
    createdAt: DateTime.fromISO(createdAt),
  }).create()
  return { organizationId, boat }
}

test.group('Coût des documents — période au jour de Paris (#1369)', () => {
  test('budget: {title}')
    .with(CASES)
    .run(async ({ assert }, { createdAt, issuedAt, expected }) => {
      const { boat } = await seedDocument(createdAt, issuedAt)
      const service = new BudgetService()

      const months: string[] = []
      for (const year of [2026, 2027]) {
        const budget = await service.getForBoat(boat, year)
        for (const row of budget.monthly) {
          if (row.documents === 0) continue
          assert.equal(row.documents, 150)
          months.push(`${year}-${String(row.month).padStart(2, '0')}`)
        }
      }

      assert.deepEqual(months, [expected])
    })

  test('fleet report: {title}')
    .with(CASES)
    .run(async ({ assert }, { createdAt, issuedAt, expected }) => {
      const { organizationId, boat } = await seedDocument(createdAt, issuedAt)
      const service = await app.container.make(FleetReportingService)

      const months: string[] = []
      for (const year of [2026, 2027]) {
        const report = await service.getReport(
          organizationId,
          [{ id: boat.id, name: boat.name }],
          { preset: 'year' },
          DateTime.fromISO(`${year}-06-15T12:00:00Z`)
        )
        for (const row of report.monthly) {
          if (row.costs.documents === 0) continue
          assert.equal(row.costs.documents, 150)
          months.push(row.month)
        }
      }

      assert.deepEqual(months, [expected])
    })
})
