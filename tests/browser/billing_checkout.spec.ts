import { test } from '@japa/runner'
import AuditLog from '#models/audit_log'
import Organization from '#models/organization'
import { createAdminUser, createEnterpriseAdminUser } from '#tests/browser/helpers'
import { interceptStripe } from '#tests/browser/rental_helpers'
import { swapCheckoutStripeService, swapStripeConnectService } from '#tests/support/fakes'
import { stripePromotionCode } from '#tests/support/stripe'
import { truncateDb } from '#tests/utils/db'

test.group('E2E · Abonnement et facturation', (group) => {
  group.each.setup(() => truncateDb())

  test('passer au plan Pro annuel avec un code promo mène à Stripe', async ({
    browserContext,
    visit,
    assert,
    cleanup,
  }) => {
    const stripe = swapCheckoutStripeService({
      promotionCode: stripePromotionCode({ id: 'promo_valid', code: 'BIENVENUE20' }),
    })
    cleanup(() => stripe.restore())
    const user = await createAdminUser('starter')
    await browserContext.loginAs(user)

    const page = await visit('/settings/billing')
    await page.waitForLoadState('networkidle')
    await interceptStripe(page)
    const annual = page.getByRole('button', { name: /^Annual/ })
    await annual.click()
    assert.equal(await annual.getAttribute('aria-pressed'), 'true')
    await page.getByLabel('Promo code').fill('BIENVENUE20')
    await page.getByRole('button', { name: 'Upgrade to Pro' }).click()
    await page.waitForURL('https://checkout.stripe.test/cs_fake_1')

    assert.deepEqual(stripe.promotionCodeLookups, ['BIENVENUE20'])
    assert.lengthOf(stripe.checkoutSessions, 1)
    assert.equal(stripe.checkoutSessions[0].promotionCodeId, 'promo_valid')
    const log = await AuditLog.findByOrFail('action', 'billing.checkout')
    assert.deepEqual(log.metadata, {
      planTier: 'pro',
      interval: 'year',
      modules: [],
      promoCode: 'BIENVENUE20',
    })
    // Le plan ne change qu'au webhook de Stripe.
    const org = await Organization.findOrFail(user.organizationId)
    assert.equal(org.plan, 'starter')
  })

  test('relier son compte Stripe pour encaisser les factures', async ({
    browserContext,
    visit,
    assert,
    cleanup,
  }) => {
    const stripe = swapStripeConnectService()
    cleanup(() => stripe.restore())
    const user = await createEnterpriseAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/settings/billing')
    await page.waitForLoadState('networkidle')
    await interceptStripe(page)
    await page.getByRole('button', { name: 'Connect my Stripe account' }).click()
    await page.waitForURL(`https://connect.stripe.test/setup/acct_fake_${user.organizationId}`)
    const org = await Organization.findOrFail(user.organizationId)
    assert.equal(org.stripeConnectAccountId, `acct_fake_${org.id}`)
    assert.isFalse(org.stripeConnectChargesEnabled)

    // Dossier rempli chez Stripe : il renvoie sur l'application, qui relit le compte.
    await page.goto(stripe.accountLinks[0].returnUrl)
    await page.locator('[data-testid="online-payments"]').getByText('Active').waitFor()
    await org.refresh()
    assert.isTrue(org.stripeConnectChargesEnabled)
  })
})
