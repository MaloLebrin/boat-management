import { test } from '@japa/runner'
import hash from '@adonisjs/core/services/hash'
import mail from '@adonisjs/mail/services/main'
import type { Browser } from 'playwright'
import NotificationPreference from '#models/notification_preference'
import type User from '#models/user'
import UserSession from '#models/user_session'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser, DEFAULT_PASSWORD } from '#tests/browser/helpers'
import {
  open,
  openSettingsSection,
  signIn,
  signOut,
  waitForMessage,
} from '#tests/browser/account_helpers'

const NEW_PASSWORD = 'NouveauCap2026!'

/** Un second appareil : son propre contexte, donc ses propres cookies. */
async function signedInDevice(browser: Browser, user: User) {
  const context = await browser.newContext()
  await context.loginAs(user)
  const page = await context.newPage()
  await open(page, '/dashboard')
  return { context, page }
}

test.group('E2E · Réglages du compte', (group) => {
  group.each.setup(() => truncateDb())
  // Se connecter depuis un appareil inconnu envoie un e-mail d'alerte.
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('modifier son nom depuis le profil', async ({ browserContext, visit, assert }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    const form = page.locator('form').filter({ has: page.locator('input[name="fullName"]') })
    await form.locator('input[name="fullName"]').fill('Isabelle Autissier')
    await form.getByRole('button', { name: 'Save changes' }).click()
    await waitForMessage(page, 'Profile updated.')

    await user.refresh()
    assert.equal(user.fullName, 'Isabelle Autissier')
    await open(page, '/settings/me')
    await page.assertInputValue('input[name="fullName"]', 'Isabelle Autissier')
  })

  test("changer de mot de passe déconnecte l'autre appareil, pas celui-ci", async ({
    browser,
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)
    const other = await signedInDevice(browser, user)

    try {
      await other.page.assertPath('/dashboard')

      const page = await visit('/settings/me')
      await page.waitForLoadState('networkidle')
      const form = page
        .locator('form')
        .filter({ has: page.locator('input[name="currentPassword"]') })
      await form.locator('input[name="currentPassword"]').fill(DEFAULT_PASSWORD)
      await form.locator('input[name="password"]').fill(NEW_PASSWORD)
      await form.locator('input[name="passwordConfirmation"]').fill(NEW_PASSWORD)
      await form.getByRole('button', { name: 'Change password' }).click()
      await waitForMessage(page, 'Password updated. Your other devices have been signed out.')

      await user.refresh()
      assert.isTrue(await hash.verify(user.password, NEW_PASSWORD))

      await open(other.page, '/dashboard')
      await other.page.assertPath('/login')
      await open(page, '/dashboard')
      await page.assertPath('/dashboard')

      await signOut(page)
      await signIn(page, user.email, NEW_PASSWORD)
      await page.waitForURL('**/dashboard')
    } finally {
      await other.context.close()
    }
  })

  test('déconnecter à distance un autre appareil', async ({
    browser,
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const other = await signedInDevice(browser, user)

    try {
      await browserContext.loginAs(user)
      const page = await visit('/settings/me')
      await page.waitForLoadState('networkidle')
      const rows = page.getByTestId('session-row')
      assert.equal(await rows.count(), 2)

      await rows.getByRole('button', { name: /^Sign out / }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click()
      await page.getByText('No other open session.').waitFor()

      assert.equal(await rows.count(), 1)
      assert.lengthOf(
        await UserSession.query().where('userId', user.id).whereNotNull('revokedAt'),
        1
      )
      await open(other.page, '/dashboard')
      await other.page.assertPath('/login')
      await open(page, '/dashboard')
      await page.assertPath('/dashboard')
    } finally {
      await other.context.close()
    }
  })

  test('régler ses préférences de notification', async ({ browserContext, visit, assert }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'Notifications', '/settings/notifications')
    const billingEmail = page.getByRole('checkbox', { name: 'Billing — Email' })
    const fleetPush = page.getByRole('checkbox', { name: 'Fleet & maintenance — Push' })
    assert.isFalse(await billingEmail.isChecked())
    assert.isTrue(await fleetPush.isChecked())

    await billingEmail.check()
    await fleetPush.uncheck()
    await page.getByRole('checkbox', { name: /^Quiet hours/ }).check()
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/settings/notifications') && response.request().method() === 'GET'
    )
    await page.getByRole('button', { name: 'Save my preferences' }).click()
    await saved

    const preferences = await NotificationPreference.query().where('userId', user.id)
    const of = (family: string) => preferences.find((row) => row.family === family)!
    assert.isTrue(of('billing').email)
    assert.isFalse(of('fleet').push)
    assert.isTrue(of('billing').push)
    await user.refresh()
    assert.isTrue(user.notificationQuietHours)

    await open(page, '/settings/notifications')
    assert.isTrue(await billingEmail.isChecked())
    assert.isFalse(await fleetPush.isChecked())
  })
})
