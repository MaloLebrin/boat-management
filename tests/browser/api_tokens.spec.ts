import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { truncateDb } from '#tests/utils/db'
import { createBoatForUser, createEnterpriseAdminUser } from '#tests/browser/helpers'
import { open, openSettingsSection } from '#tests/browser/account_helpers'

test.group("E2E · Jetons d'API", (group) => {
  group.each.setup(() => truncateDb())

  test("créer un jeton d'API affiché une seule fois, s'en servir, le révoquer", async ({
    browserContext,
    visit,
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await createBoatForUser(user, { name: 'Ondine' })
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'API', '/settings/api')
    await page.getByLabel('Name', { exact: true }).fill('Logiciel de port')
    await page.getByRole('button', { name: 'Create token' }).click()
    const secretField = page.getByRole('textbox', { name: 'Token secret' })
    await secretField.waitFor()
    const secret = await secretField.inputValue()
    const boats = () => client.get('/api/v1/boats').header('Authorization', `Bearer ${secret}`)

    const allowed = await boats()
    allowed.assertStatus(200)
    assert.include(allowed.text(), 'Ondine')

    await open(page, '/settings/api')
    const row = page.getByTestId('api-token-list').getByRole('row').filter({
      hasText: 'Logiciel de port',
    })
    await row.waitFor()
    assert.equal(await secretField.count(), 0)
    assert.notInclude(await page.content(), secret)

    await row.getByRole('button', { name: 'Revoke' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke', exact: true }).click()
    await page.getByText('No tokens', { exact: true }).waitFor()
    assert.lengthOf(await db.from('auth_access_tokens').select('id'), 0)
    const refused = await boats()
    refused.assertStatus(401)
  })
})
