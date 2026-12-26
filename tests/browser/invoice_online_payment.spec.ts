import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import Organization from '#models/organization'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import { createEnterpriseAdminUser } from '#tests/browser/helpers'
import { ANONYMOUS_CONTEXT, interceptStripe } from '#tests/browser/rental_helpers'
import { swapStripeConnectService } from '#tests/support/fakes'
import { truncateDb } from '#tests/utils/db'

/** Une facture envoyée de 120 €, dans une organisation reliée à Stripe. */
async function decor() {
  const user = await createEnterpriseAdminUser()
  const org = await Organization.findOrFail(user.organizationId)
  await org
    .merge({
      stripeConnectAccountId: 'acct_loueur',
      stripeConnectChargesEnabled: true,
      stripeConnectDetailsSubmitted: true,
    })
    .save()
  const invoice = await InvoiceFactory.apply('invoice')
    .merge({
      organizationId: org.id,
      clientName: 'Camille Voile',
      status: 'sent',
    })
    .create()
  return { user, invoice }
}

test.group("E2E · Paiement en ligne d'une facture", (group) => {
  group.each.setup(() => truncateDb())

  test('le loueur crée le lien, son client paie sans compte', async ({
    browserContext,
    browser,
    visit,
    assert,
    cleanup,
  }) => {
    const stripe = swapStripeConnectService()
    cleanup(() => stripe.restore())
    const { user, invoice } = await decor()
    await browserContext.loginAs(user)

    const page = await visit(`/invoices/${invoice.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Create payment link' }).click()
    const link = await page.getByLabel('Payment link').inputValue()
    await invoice.refresh()
    assert.isNotNull(invoice.paymentToken)
    assert.isTrue(link.endsWith(`/pay/${invoice.paymentToken}`))

    const context = await browser.newContext(ANONYMOUS_CONTEXT)
    cleanup(() => context.close())
    const customer = await context.newPage()
    await interceptStripe(customer)
    await customer.goto(link)
    await customer.waitForLoadState('networkidle')
    await customer.getByRole('heading', { name: `Invoice ${invoice.number}` }).waitFor()
    await customer.getByRole('button', { name: 'Pay €120.00' }).click()
    await customer.waitForURL('https://checkout.stripe.test/cs_fake_1')

    assert.lengthOf(stripe.checkoutSessions, 1)
    assert.equal(stripe.checkoutSessions[0].accountId, 'acct_loueur')
    assert.equal(stripe.checkoutSessions[0].amountCents, 12000)
    await invoice.refresh()
    assert.equal(invoice.stripeCheckoutSessionId, 'cs_fake_1')
    // Seul le webhook de Stripe encaisse la facture.
    assert.equal(invoice.status, 'sent')
  })

  test('au retour de Stripe la page attend la confirmation, puis se dit réglée', async ({
    browser,
    assert,
    cleanup,
  }) => {
    const stripe = swapStripeConnectService()
    cleanup(() => stripe.restore())
    const { invoice } = await decor()
    await invoice.merge({ paymentToken: 'tok_client' }).save()
    const context = await browser.newContext(ANONYMOUS_CONTEXT)
    cleanup(() => context.close())
    const page = await context.newPage()
    const pay = page.getByRole('button', { name: 'Pay €120.00' })

    await page.goto('/pay/tok_client?status=success')
    await page.getByText('Payment received: confirmation may take a moment.').waitFor()
    // Pas de second paiement proposé pendant l'attente.
    assert.equal(await pay.count(), 0)

    await invoice.merge({ status: 'paid', paidAt: DateTime.now() }).save()
    await page.reload()
    await page.getByText('This invoice has been paid. Thank you!').waitFor()
    assert.equal(await pay.count(), 0)
  })
})
