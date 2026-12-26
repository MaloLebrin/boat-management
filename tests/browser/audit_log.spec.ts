import { test } from '@japa/runner'
import AuditLog from '#models/audit_log'
import { truncateDb } from '#tests/utils/db'
import { createBoatForUser, createEnterpriseAdminUser } from '#tests/browser/helpers'
import { openSettingsSection } from '#tests/browser/account_helpers'

test.group("E2E · Journal d'audit", (group) => {
  group.each.setup(() => truncateDb())

  test('retrouver ses propres actions au journal et les filtrer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await createBoatForUser(user, { name: 'Ondine', propulsionType: 'motorboat' })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/edit`)
    await page.waitForLoadState('networkidle')
    await page.locator('#name').fill('Ondine II')
    await page
      .locator(`form[action="/boats/${boat.id}"][method="put"] button[type="submit"]`)
      .click()
    await page.waitForURL(`**/boats/${boat.id}`)

    await page.goto('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'API', '/settings/api')
    await page.getByLabel('Name', { exact: true }).fill('Logiciel de port')
    await page.getByRole('button', { name: 'Create token' }).click()
    await page.getByTestId('api-token-created').waitFor()
    const actions = await AuditLog.query().where('organizationId', user.organizationId!)
    assert.includeMembers(
      actions.map((entry) => entry.action),
      ['boat.update', 'api_token.create']
    )

    await openSettingsSection(page, 'Activity log', '/settings/audit-log')
    const rows = page.locator('tbody tr')
    const update = rows.filter({ hasText: 'Boat updated' })
    await update.waitFor()
    assert.include(await update.innerText(), user.email)
    await rows.filter({ hasText: 'API token created' }).waitFor()

    await page.locator('select[name="action"]').selectOption({ label: 'API token created' })
    await page.waitForURL(/action=api_token/)
    await update.waitFor({ state: 'detached' })
    assert.equal(await rows.count(), 1)
    assert.include(await rows.innerText(), 'Logiciel de port')
  })
})
