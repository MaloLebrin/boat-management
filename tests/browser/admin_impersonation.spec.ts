import { test } from '@japa/runner'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { clickAndConfirm, createPlatformAdmin, journal } from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

test.group('E2E · Back-office : impersonation (#1272)', (group) => {
  group.each.setup(() => truncateDb())

  test("voir l'app comme un client, parcourir sa flotte, puis revenir à sa session", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const customer = await createAdminUser('pro')
    await customer.merge({ fullName: 'Paul Marin' }).save()
    await createBoatForUser(customer, { name: 'Goéland Client' })
    const admin = await createPlatformAdmin()
    await browserContext.loginAs(admin)

    const page = await visit(`/admin/users/${customer.id}`)
    await page.waitForLoadState('networkidle')
    await clickAndConfirm(page, 'View as this user', 'Start')
    await page.waitForURL('**/dashboard')

    const banner = page.getByTestId('impersonation-banner')
    await banner.getByText(`Paul Marin (${customer.email})`).waitFor()
    await page.getByRole('link', { name: 'Boats', exact: true }).first().click()
    await page.waitForURL('**/boats')
    await page.getByText('Goéland Client').first().waitFor()
    await banner.waitFor()

    await banner.getByRole('button', { name: 'Leave impersonation' }).click()
    await banner.waitFor({ state: 'detached' })
    // De retour dans la session admin : le back-office s'ouvre de nouveau.
    await page.waitForURL('**/admin/**')
    await page.getByText('Impersonation ended: you are back on your own session.').waitFor()

    const entries = await journal()
    assert.deepEqual(
      entries.map((entry) => [entry.action, entry.admin_user_id, entry.target_id]),
      [
        ['userImpersonationStarted', admin.id, String(customer.id)],
        ['userImpersonationEnded', admin.id, String(customer.id)],
      ]
    )
  })
})
