import { test } from '@japa/runner'
import Boat from '#models/boat'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import PendingImport from '#models/pending_import'
import { truncateDb } from '#tests/utils/db'
import { createBoatForUser, createEnterpriseAdminUser } from '#tests/browser/helpers'
import { waitForMessage } from '#tests/browser/account_helpers'

function csvFile(name: string, lines: string[]) {
  return { name, mimeType: 'text/csv', buffer: Buffer.from(`${lines.join('\n')}\n`) }
}

const MAINTENANCE_HEADERS = 'date;title;subject;notes;engine_caption;sail_caption;cost'

test.group('E2E · Imports CSV', (group) => {
  group.each.setup(() => truncateDb())

  test("importer un historique d'entretien, de l'aperçu à la ligne en base", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await createBoatForUser(user, { name: 'Ondine' })
    await browserContext.loginAs(user)

    const page = await visit('/settings/import')
    await page.waitForLoadState('networkidle')
    await page
      .locator('input[type="file"]')
      .setInputFiles(
        csvFile('entretien.csv', [
          MAINTENANCE_HEADERS,
          '2026-01-15;Carénage;hull;RAS;;;1250.50',
          'pas-une-date;Ligne fautive;hull;;;;',
        ])
      )
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    await page.getByText('1 valid row out of 2').waitFor()
    await page.getByRole('row').filter({ hasText: 'Ligne fautive' }).getByText('Error').waitFor()
    // L'aperçu n'écrit encore rien.
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)

    await page.getByRole('button', { name: 'Import 1 row' }).click()
    await waitForMessage(page, '1 row imported successfully.')
    const events = await BoatMaintenanceEvent.query().where('boatId', boat.id).preload('parts')
    assert.lengthOf(events, 1)
    assert.equal(events[0].title, 'Carénage')
    assert.equal(events[0].performedAt.toISODate(), '2026-01-15')
    assert.deepEqual(
      events[0].parts.map((part) => Number(part.unitPrice)),
      [1250.5]
    )
    assert.lengthOf(await PendingImport.all(), 0)

    await page.goto('/maintenance/history')
    await page.getByText('Carénage').filter({ visible: true }).first().waitFor()
  })

  test('importer des bateaux : un aperçu annulé, puis un aperçu confirmé', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await browserContext.loginAs(user)
    const file = csvFile('flotte.csv', [
      'name;manufacturer;model;year_built;length_m;registration_number;home_port',
      'Pen Duick;Fife;Cotre;1898;15.1;BR-001;Bénodet',
      'Joshua;Meta;Ketch;1962;12;BR-002;La Rochelle',
    ])

    const page = await visit('/settings/import?type=boats')
    await page.waitForLoadState('networkidle')
    const preview = async () => {
      await page.locator('input[type="file"]').setInputFiles(file)
      await page.getByRole('button', { name: 'Preview', exact: true }).click()
      await page.getByText('2 valid rows out of 2').waitFor()
    }

    await preview()
    assert.lengthOf(await PendingImport.all(), 1)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.locator('input[type="file"]').waitFor()
    assert.lengthOf(await PendingImport.all(), 0)
    assert.lengthOf(await Boat.query().where('organizationId', user.organizationId!), 0)

    await page.goto('/settings/import?type=boats')
    await page.waitForLoadState('networkidle')
    await preview()
    await page.getByRole('button', { name: 'Import 2 rows' }).click()
    await waitForMessage(page, '2 rows imported successfully.')
    const boats = await Boat.query()
      .where('organizationId', user.organizationId!)
      .orderBy('name', 'asc')
    assert.deepEqual(
      boats.map((boat) => [boat.name, boat.registrationNumber]),
      [
        ['Joshua', 'BR-002'],
        ['Pen Duick', 'BR-001'],
      ]
    )

    await page.goto('/boats')
    await page.getByText('Pen Duick').first().waitFor()
  })
})
