import { test } from '@japa/runner'
import Client from '#models/client'
import DataExport from '#models/data_export'
import {
  clickAndConfirm,
  createPlatformAdmin,
  openAdminSection,
} from '#tests/browser/admin_helpers'
import { createAdminUser } from '#tests/browser/helpers'
import {
  createExport,
  createImport,
  createStalledExport,
  SECRET,
} from '#tests/functional/admin/data_transfers_helpers'
import { truncateDb } from '#tests/utils/db'

test.group('E2E · Back-office : imports et exports (#1365)', (group) => {
  group.each.setup(() => truncateDb())

  test('relancer un import en échec, puis un export, et les retrouver au journal', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const customer = await createAdminUser('enterprise')
    const pending = await createImport(customer)
    const dataExport = await createExport(customer)
    await createStalledExport(customer)
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    await openAdminSection(page, 'Imports and exports', '/admin/data-transfers')
    const table = page.getByTestId('admin-data-transfers-table')
    await table.getByText('Unexpected error: see the server logs').waitFor()
    assert.notInclude(await page.content(), SECRET)

    await clickAndConfirm(page, `Retry no. ${pending.id}`, 'Retry')
    await page.getByText('No import matches these filters.').waitFor()
    assert.lengthOf(await Client.query().where('organizationId', customer.organizationId!), 2)

    await page.getByText('Exports', { exact: true }).click()
    await page.waitForURL('**/admin/data-transfers?*kind=export*')
    await table.getByText('Stuck', { exact: true }).waitFor()
    await clickAndConfirm(page, `Retry no. ${dataExport.id}`, 'Retry')
    await table.getByText('Ready', { exact: true }).waitFor()
    const ready = await DataExport.findOrFail(dataExport.id)
    assert.equal(ready.status, 'ready')

    await openAdminSection(page, 'Log', '/admin/actions')
    const row = page.getByRole('row').filter({ hasText: 'Export retried' })
    await row.getByText('Failed → Queued').waitFor()
    await row.getByRole('link', { name: `Export no. ${dataExport.id}` }).click()
    await page.waitForURL('**/admin/data-transfers?kind=export')
  })
})
