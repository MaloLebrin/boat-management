import { test } from '@japa/runner'
import hash from '@adonisjs/core/services/hash'
import mail from '@adonisjs/mail/services/main'
import EmailVerificationToken from '#models/email_verification_token'
import PasswordResetToken from '#models/password_reset_token'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser } from '#tests/browser/helpers'
import {
  open,
  openMailbox,
  signIn,
  waitForMessage,
  type FakeMailbox,
} from '#tests/browser/account_helpers'

const NEW_PASSWORD = 'NouveauCap2026!'

test.group('E2E · Mot de passe oublié et adresse e-mail', (group) => {
  let mailbox: FakeMailbox

  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mailbox = openMailbox()
    return () => mail.restore()
  })

  test('mot de passe oublié : du lien reçu à la connexion', async ({ visit, assert }) => {
    const user = await createAdminUser()

    const page = await visit('/login')
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Forgot?' }).click()
    await page.waitForURL('**/forgot-password')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Email').fill(user.email)
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await page.getByText('Link sent').waitFor()

    await open(page, mailbox.linkFor(user.email, '/reset-password'))
    assert.notInclude(page.url(), 'token=', "le jeton ne reste pas dans l'adresse")
    await page.getByLabel('New password').fill(NEW_PASSWORD)
    await page.getByLabel('Confirm password').fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'Reset password' }).click()
    await page.waitForURL('**/login')
    await page.waitForLoadState('networkidle')

    await user.refresh()
    assert.isTrue(await hash.verify(user.password, NEW_PASSWORD))
    assert.lengthOf(await PasswordResetToken.query().where('email', user.email), 0)

    await signIn(page, user.email, NEW_PASSWORD)
    await page.waitForURL('**/dashboard')
  })

  test("vérifier son adresse depuis le bandeau et le lien de l'e-mail", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await user.merge({ emailVerifiedAt: null }).save()
    await browserContext.loginAs(user)

    const page = await visit('/dashboard')
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Confirm now' }).click()
    await page.waitForURL('**/verify-email')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Send the link again' }).click()
    await waitForMessage(page, 'If that address still needs confirming, a link is on its way.')

    await open(page, mailbox.linkFor(user.email, '/verify-email/confirm'))
    await page.assertPath('/dashboard')
    await waitForMessage(page, 'Your email address is confirmed.')
    assert.equal(await page.getByRole('link', { name: 'Confirm now' }).count(), 0)

    await user.refresh()
    assert.isNotNull(user.emailVerifiedAt)
    assert.lengthOf(await EmailVerificationToken.query().where('email', user.email), 0)
  })
})
