import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import type { Page } from 'playwright'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { createMemberUser } from '#tests/functional/helpers'
import { createAdminUser, DEFAULT_PASSWORD } from '#tests/browser/helpers'
import {
  clickAndConfirm,
  createPlatformAdmin,
  linkSentTo,
  openAdminSection,
  openSecondBrowser,
} from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await page.waitForLoadState('networkidle')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.locator('button[type="submit"]').click()
}

test.group('E2E · Back-office : utilisateurs (#1272)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => () => mail.restore())

  test('suspendre un compte lui ferme la connexion, le réactiver la rouvre', async ({
    browserContext,
    browser,
    visit,
    assert,
  }) => {
    mail.fake()
    const customer = await createAdminUser('pro')
    await customer.merge({ fullName: 'Paul Marin' }).save()
    await UserFactory.merge({ fullName: 'Rose Ancre' }).create()
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    await openAdminSection(page, 'Users', '/admin/users')
    const table = page.getByTestId('admin-users-table')
    await table.getByRole('link', { name: 'Rose Ancre' }).waitFor()
    await page.getByPlaceholder('Email or name').fill(customer.email)
    await table.getByRole('link', { name: 'Rose Ancre' }).waitFor({ state: 'detached' })
    await table.getByRole('link', { name: 'Paul Marin' }).click()
    await page.waitForURL(`**/admin/users/${customer.id}`)

    await clickAndConfirm(page, 'Suspend the account', 'Suspend')
    await page.getByTestId('admin-user-suspended-badge').waitFor()
    await customer.refresh()
    assert.isNotNull(customer.suspendedAt)

    const customerContext = await openSecondBrowser(browser)
    const customerPage = await customerContext.visit('/login')
    await submitLogin(customerPage, customer.email, DEFAULT_PASSWORD)
    await customerPage.getByText('This account is suspended.').waitFor()
    await customerPage.assertPath('/login')

    await clickAndConfirm(page, 'Reactivate the account', 'Reactivate')
    await page.getByTestId('admin-user-suspended-badge').waitFor({ state: 'detached' })
    await customer.refresh()
    assert.isNull(customer.suspendedAt)

    await submitLogin(customerPage, customer.email, DEFAULT_PASSWORD)
    await customerPage.waitForURL('**/dashboard')
    await customerContext.close()
  })

  test('envoyer un lien de réinitialisation, que le client utilise', async ({
    browserContext,
    browser,
    visit,
    assert,
  }) => {
    const { messages } = mail.fake()
    const customer = await createAdminUser('pro')
    const passwordBefore = customer.password
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit(`/admin/users/${customer.id}`)
    await page.waitForLoadState('networkidle')
    await clickAndConfirm(page, 'Send a password reset link', 'Send')
    await page.getByText('A password reset link has been sent to the user.').waitFor()

    const customerContext = await openSecondBrowser(browser)
    const customerPage = await customerContext.visit(linkSentTo(messages, customer.email))
    await customerPage.waitForLoadState('networkidle')
    await customerPage.locator('#password').fill('NewPassword456!')
    await customerPage.locator('#passwordConfirmation').fill('NewPassword456!')
    await customerPage.locator('button[type="submit"]').click()
    await customerPage.waitForURL('**/login')
    await submitLogin(customerPage, customer.email, 'NewPassword456!')
    await customerPage.waitForURL('**/dashboard')
    await customerContext.close()

    await customer.refresh()
    assert.notEqual(customer.password, passwordBefore)
  })

  test("demander la suppression d'un compte en ressaisissant son e-mail, puis l'annuler", async ({
    browserContext,
    visit,
    assert,
  }) => {
    mail.fake()
    const customer = await createAdminUser('pro')
    // Un simple membre : le seul admin d'une organisation ne peut pas être supprimé.
    const member = await createMemberUser(customer.organizationId!)
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit(`/admin/users/${member.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Request account deletion' }).click()
    const dialog = page.getByRole('dialog')
    const confirm = dialog.getByRole('button', { name: 'Request deletion', exact: true })
    assert.isTrue(await confirm.isDisabled())
    await dialog.getByLabel('Account email').fill(member.email)
    await confirm.click()
    await page.getByTestId('admin-user-deletion-pending').waitFor()
    const pending = await User.findOrFail(member.id)
    assert.isNotNull(pending.deletionRequestedAt)
    assert.isNull(pending.anonymizedAt)

    await clickAndConfirm(page, 'Cancel the deletion request', 'Cancel deletion')
    await page.getByRole('button', { name: 'Request account deletion' }).waitFor()
    await pending.refresh()
    assert.isNull(pending.deletionRequestedAt)
  })
})
