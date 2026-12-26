import { test } from '@japa/runner'
import Client from '#models/client'
import { ClientFactory } from '#database/factories/client_factory'
import { createEnterpriseAdminUser } from '#tests/browser/helpers'
import { field } from '#tests/browser/rental_helpers'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { truncateDb } from '#tests/utils/db'

async function decorWithClient() {
  const user = await createEnterpriseAdminUser()
  const client = await ClientFactory.merge({
    organizationId: user.organizationId!,
    firstName: 'Camille',
    lastName: 'Voile',
    email: 'camille@example.com',
    status: 'active',
  }).create()
  return { user, client }
}

test.group('E2E · Clients', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreCloudinary())

  test('créer un client puis ouvrir sa fiche', async ({ browserContext, visit, assert }) => {
    const user = await createEnterpriseAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/clients')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '+ Add a client' }).first().click()
    const form = page.locator('form').filter({ hasText: 'First name' })
    await field(form, 'First name').fill('Claire')
    await field(form, 'Last name').fill('Dubois')
    await field(form, 'Email (optional)').fill('claire@example.com')
    await field(form, 'Phone (optional)').fill('06 12 34 56 78')
    await field(form, 'Address (optional)').fill('3 quai des Sardiniers, Concarneau')
    await form.locator('input[name="gdprConsent"]').check()
    await form.getByRole('button', { name: 'Save' }).click()
    await form.waitFor({ state: 'detached' })

    await page.getByRole('link', { name: 'View' }).click()
    await page.waitForURL(/\/clients\/\d+$/)
    await page.getByRole('heading', { level: 1, name: 'Claire Dubois' }).waitFor()
    await page.getByText('3 quai des Sardiniers, Concarneau').waitFor()

    const client = await Client.findByOrFail('email', 'claire@example.com')
    assert.equal(client.organizationId, user.organizationId)
    assert.equal(client.firstName, 'Claire')
    assert.equal(client.lastName, 'Dubois')
    assert.equal(client.phone, '06 12 34 56 78')
    assert.equal(client.status, 'active')
    assert.isNotNull(client.gdprConsentAt)
    assert.isTrue(page.url().endsWith(`/clients/${client.id}`))
  })

  test('modifier un client dans la liste', async ({ browserContext, visit, assert }) => {
    const { user, client } = await decorWithClient()
    await browserContext.loginAs(user)

    const page = await visit('/clients')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const form = page.locator('form').filter({ hasText: 'First name' })
    await field(form, 'Last name').fill('Voile-Martin')
    await field(form, 'Status').selectOption('inactive')
    await form.getByRole('button', { name: 'Save' }).click()
    await form.waitFor({ state: 'detached' })
    await page.getByText('Camille Voile-Martin').waitFor()

    await client.refresh()
    assert.equal(client.lastName, 'Voile-Martin')
    assert.equal(client.status, 'inactive')
    assert.equal(client.email, 'camille@example.com')
  })

  test('supprimer un client après confirmation', async ({ browserContext, visit, assert }) => {
    // Supprimer un client vide aussi son dossier de documents.
    const cloud = swapFakeCloudinary()
    const { user, client } = await decorWithClient()
    await browserContext.loginAs(user)

    const page = await visit('/clients')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Delete client' })
    assert.isNotNull(await Client.find(client.id))
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByText('No clients yet').waitFor()

    assert.isNull(await Client.find(client.id))
    assert.lengthOf(cloud.deletedFolders, 1)
  })
})
