import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import DataExport from '#models/data_export'
import FleetExportService from '#services/fleet_export_service'
import { EXPORT_ASYNC_THRESHOLD } from '#shared/constants/exports'
import { createInvoice } from '#tests/functional/exports/helpers'
import { truncateDb } from '#tests/utils/db'
import {
  createBoatForUser,
  createEnterpriseAdminUser,
  createMaintenanceEventForBoat,
} from '#tests/browser/helpers'
import { downloadFrom, waitForMessage } from '#tests/browser/account_helpers'

/** Le seuil est franchi sans créer des milliers de lignes : seul le comptage est truqué. */
class OverThresholdExportService extends FleetExportService {
  override async count() {
    return EXPORT_ASYNC_THRESHOLD + 1
  }
}

test.group('E2E · Exports', (group) => {
  group.each.setup(() => truncateDb())

  test("télécharger l'entretien d'un bateau, borné à la période choisie", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await createBoatForUser(user, { name: 'Ondine' })
    await createMaintenanceEventForBoat(boat, {
      title: 'Carénage de printemps',
      performedAt: DateTime.fromISO('2026-03-10'),
    })
    await createMaintenanceEventForBoat(boat, {
      title: 'Hivernage ancien',
      performedAt: DateTime.fromISO('2024-11-02'),
    })
    await browserContext.loginAs(user)

    const page = await visit('/settings/import')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('From', { exact: true }).fill('2026-01-01')
    await page.getByLabel('To', { exact: true }).fill('2026-06-30')
    const file = await downloadFrom(page, () =>
      page.getByRole('link', { name: 'Maintenance (.csv)' }).click()
    )

    assert.match(file.filename, /^maintenance.*\.csv$/)
    assert.include(file.content, 'Carénage de printemps')
    assert.notInclude(file.content, 'Hivernage ancien')
  })

  test('un export volumineux se retrouve dans les réglages et se télécharge', async ({
    browserContext,
    visit,
    assert,
    cleanup,
  }) => {
    const overThreshold = await app.container.make(OverThresholdExportService)
    app.container.swap(FleetExportService, () => overThreshold)
    cleanup(() => app.container.restore(FleetExportService))
    const user = await createEnterpriseAdminUser()
    await createInvoice(user.organizationId!, { number: 'FAC-000042' })
    await browserContext.loginAs(user)

    const page = await visit('/invoices')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    // Les filtres de la liste portent les mêmes libellés : on vise la fenêtre.
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('From', { exact: true }).fill('2026-01-01')
    await dialog.getByLabel('To', { exact: true }).fill('2026-12-31')
    await page.getByTestId('invoices-export-download').click()
    await waitForMessage(page, 'Large export: it is being generated.')
    const dataExport = await DataExport.findByOrFail('userId', user.id)
    assert.equal(dataExport.status, 'ready')

    await page.goto('/settings/exports')
    const row = page.getByRole('row').filter({ hasText: 'Sales journal' })
    await row.getByText('Ready').waitFor()
    const file = await downloadFrom(page, () => row.getByRole('link', { name: 'Download' }).click())
    assert.match(file.filename, /\.csv$/)
    assert.include(file.content, 'FAC-000042')
  })
})
