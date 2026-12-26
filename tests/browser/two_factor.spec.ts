import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import mail from '@adonisjs/mail/services/main'
import type { Page } from 'playwright'
import TwoFactorRecoveryCode from '#models/two_factor_recovery_code'
import type User from '#models/user'
import TwoFactorService from '#services/two_factor_service'
import { TOTP_PERIOD_SECONDS } from '#shared/constants/two_factor'
import { totpCode } from '#utils/totp'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser, DEFAULT_PASSWORD } from '#tests/browser/helpers'
import {
  open,
  openMailbox,
  signIn,
  signOut,
  waitForMessage,
  type FakeMailbox,
} from '#tests/browser/account_helpers'

/**
 * Code du pas suivant : celui de l'activation est consommé (anti-rejeu), et le
 * serveur accepte un pas d'avance. Évite d'attendre trente secondes.
 */
function nextCode(secret: string): string {
  return totpCode(secret, Date.now() + TOTP_PERIOD_SECONDS * 1000)
}

/** Second facteur déjà actif, par le service : rend le secret et les codes de secours. */
async function enableTwoFactor(user: User) {
  const service = await app.container.make(TwoFactorService)
  const { secret } = await service.beginSetup(user)
  const result = await service.confirmSetup(user, totpCode(secret))
  return { secret, recoveryCodes: result!.recoveryCodes }
}

async function signInWithCode(page: Page, user: User, code: string) {
  await open(page, '/login')
  await signIn(page, user.email, DEFAULT_PASSWORD)
  await page.waitForURL('**/login/2fa')
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Code', { exact: true }).fill(code)
  await page.getByRole('button', { name: 'Verify and sign in' }).click()
  await page.waitForURL('**/dashboard')
}

test.group('E2E · Double authentification', (group) => {
  let mailbox: FakeMailbox

  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mailbox = openMailbox()
    return () => mail.restore()
  })

  test('activer avec un code TOTP, puis se reconnecter en passant le défi', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    // La langue de l'e-mail suit le compte, pas le navigateur.
    await user.merge({ locale: 'en' }).save()
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    const card = page.getByTestId('two-factor-card')
    await card.getByRole('button', { name: 'Enable two-factor authentication' }).click()
    await card.getByRole('img', { name: 'Two-factor authentication setup QR code' }).waitFor()
    const secret = await card.getByTestId('two-factor-secret').innerText()
    await card.locator('input[name="code"]').fill(totpCode(secret))
    await card.getByRole('button', { name: 'Confirm', exact: true }).click()

    const codes = card.getByTestId('two-factor-recovery-codes').getByRole('listitem')
    await codes.first().waitFor()
    await user.refresh()
    assert.isNotNull(user.twoFactorConfirmedAt)
    assert.lengthOf(
      await TwoFactorRecoveryCode.query().where('userId', user.id),
      await codes.count()
    )
    assert.include(
      mailbox.to(user.email).map((email) => email.subject),
      'FleetAi — two-factor authentication enabled'
    )

    // Les codes de secours ne sont montrés qu'une fois.
    await open(page, '/settings/me')
    await card.getByTestId('two-factor-remaining').waitFor()
    assert.equal(await codes.count(), 0)

    await signOut(page)
    await signIn(page, user.email, DEFAULT_PASSWORD)
    await page.waitForURL('**/login/2fa')
    await page.waitForLoadState('networkidle')
    // Le mot de passe seul n'ouvre rien.
    await page.goto('/dashboard')
    await page.assertPath('/login')

    await signInWithCode(page, user, nextCode(secret))
    await page.assertPath('/dashboard')
  })

  test('se connecter avec un code de secours, puis désactiver', async ({ visit, assert }) => {
    const user = await createAdminUser()
    const { secret, recoveryCodes } = await enableTwoFactor(user)

    const page = await visit('/login')
    await signInWithCode(page, user, recoveryCodes[0])

    await open(page, '/settings/me')
    const card = page.getByTestId('two-factor-card')
    // Le code servi est brûlé, les autres restent.
    const left = await TwoFactorRecoveryCode.query().where('userId', user.id).whereNull('usedAt')
    assert.lengthOf(left, recoveryCodes.length - 1)

    const form = card.locator('form').filter({ has: page.locator('input[name="password"]') })
    await form.locator('input[name="password"]').fill(DEFAULT_PASSWORD)
    await form.locator('input[name="code"]').fill(nextCode(secret))
    await form.getByRole('button', { name: 'Disable', exact: true }).click()

    await waitForMessage(page, 'Two-factor authentication disabled.')
    await card.getByRole('button', { name: 'Enable two-factor authentication' }).waitFor()
    await user.refresh()
    assert.isNull(user.twoFactorConfirmedAt)
    assert.isNull(user.twoFactorSecret)
    assert.lengthOf(await TwoFactorRecoveryCode.query().where('userId', user.id), 0)

    await signOut(page)
    await signIn(page, user.email, DEFAULT_PASSWORD)
    await page.waitForURL('**/dashboard')
  })
})
