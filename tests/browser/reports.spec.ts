import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { readFile } from 'node:fs/promises'
import type User from '#models/user'
import { BoatFuelLogFactory } from '#database/factories/boat_fuel_log_factory'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { truncateDb } from '#tests/utils/db'

/** Des pleins datés de 2025 : les chiffres ne dépendent pas du jour du test. */
async function seedFleet(admin: User): Promise<void> {
  const fuel = async (name: string, logs: Array<[fueledAt: string, totalCost: string]>) => {
    const boat = await createBoatForUser(admin, { name })
    for (const [fueledAt, totalCost] of logs) {
      await BoatFuelLogFactory.merge({
        boatId: boat.id,
        organizationId: admin.organizationId!,
        fueledAt: DateTime.fromISO(`${fueledAt}T10:00:00Z`),
        totalCost,
      }).create()
    }
  }
  await fuel('Albatros', [
    ['2025-02-10', '120.00'],
    ['2025-05-10', '500.00'],
  ])
  await fuel('Bécassine', [['2025-02-12', '30.00']])
}

test.group('E2E · Rapports de flotte (#1272)', (group) => {
  group.each.setup(() => truncateDb())

  test('borner la période et le bateau change les chiffres, que le CSV reprend', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const admin = await createAdminUser('pro')
    await seedFleet(admin)
    await browserContext.loginAs(admin)

    const page = await visit('/reports')
    await page.waitForLoadState('networkidle')
    const table = page.locator('[data-test="report-table"]')
    const total = table.getByRole('row').filter({ hasText: 'Fleet total' })

    await page.getByLabel('Period').selectOption('custom')
    await page.getByLabel('From', { exact: true }).fill('2025-01-01')
    await page.getByLabel('To', { exact: true }).fill('2025-03-31')
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await page.waitForURL('**/reports?*from=2025-01-01*')
    await total.getByText('150.00').waitFor()

    await page.getByLabel('To', { exact: true }).fill('2025-12-31')
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await total.getByText('650.00').waitFor()

    await page.getByLabel('Boat', { exact: true }).selectOption({ label: 'Albatros' })
    await total.getByText('620.00').waitFor()
    assert.equal(await table.getByRole('link', { name: 'Bécassine' }).count(), 0)

    const downloading = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Export CSV' }).click()
    const file = await downloading
    assert.equal(file.suggestedFilename(), 'rapport_flotte_2025-01-01_2025-12-31.csv')
    const csv = await readFile(await file.path(), 'utf8')
    const lines = csv.replace(/^\uFEFF/, '').split('\r\n')
    assert.isTrue(lines[1].startsWith('Albatros;0;620;'))
    assert.isTrue(lines[2].startsWith('FLEET TOTAL;0;620;'))
    assert.lengthOf(lines, 3)
  })
})
