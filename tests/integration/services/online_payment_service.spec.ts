import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import type Invoice from '#models/invoice'
import Notification from '#models/notification'
import Organization from '#models/organization'
import type User from '#models/user'
import CreditNoteService from '#services/credit_note_service'
import OnlinePaymentService from '#services/online_payment_service'
import {
  InvoiceNotPayableError,
  OnlinePaymentsUnavailableError,
  PaymentLinkNotFoundError,
} from '#exceptions/billing_errors'
import { ClientFactory } from '#database/factories/client_factory'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import { InvoiceLineFactory } from '#database/factories/invoice_line_factory'
import { createAdminUser, createEnterpriseAdminUser } from '#tests/functional/helpers'
import { restoreStripeService, swapStripeConnectService } from '#tests/support/fakes'
import { stripeInvoiceCheckoutSession } from '#tests/support/stripe'
import type Stripe from 'stripe'

/**
 * `OnlinePaymentService` (#876), testé en direct (#1070) : compte Stripe
 * connecté de l'organisation, lien de paiement public des factures et
 * règlement par le webhook. Stripe est remplacé par `swapStripeConnectService`
 * — le garde réseau du bootstrap ferait échouer tout appel oublié.
 *
 * Facture de référence : 100 € HT, TVA 20 % → 120 € TTC, envoyée.
 */

async function connectedOrg(user: User, accountId = `acct_${user.organizationId}`) {
  const org = await Organization.findOrFail(user.organizationId)
  org.stripeConnectAccountId = accountId
  org.stripeConnectChargesEnabled = true
  org.stripeConnectDetailsSubmitted = true
  await org.save()
  return org
}

async function sentInvoice(
  organizationId: number,
  overrides: Partial<Pick<Invoice, 'status' | 'paymentToken' | 'kind' | 'currency'>> = {}
) {
  const client = await ClientFactory.merge({
    organizationId,
    email: 'alice@example.com',
  }).create()
  const invoice = await InvoiceFactory.apply('invoice')
    .apply('sent')
    .merge({ organizationId, clientId: client.id, clientName: 'Alice Martin' })
    .create()
  // Les états d'une fabrique s'appliquent après `merge()` : les surcharges se
  // posent donc après la création.
  invoice.merge(overrides)
  if (invoice.status === 'paid') invoice.paidAt = DateTime.now()
  await invoice.save()
  await InvoiceLineFactory.merge({ invoiceId: invoice.id }).create()
  return invoice
}

function service() {
  return app.container.make(OnlinePaymentService)
}

/** Rejoue le webhook comme le contrôleur : dans une transaction, validée. */
async function completeCheckout(session: Stripe.Checkout.Session, accountId: string) {
  const payments = await service()
  await db.transaction((trx) => payments.handleCheckoutCompleted(session, accountId, trx))
}

test.group('OnlinePaymentService — compte connecté', (group) => {
  group.each.teardown(() => restoreStripeService())

  test('état du compte : aucun, en attente, actif', async ({ assert }) => {
    swapStripeConnectService()
    const payments = await service()
    const org = new Organization()

    org.stripeConnectAccountId = null
    assert.equal(payments.accountState(org), 'none')
    org.stripeConnectAccountId = 'acct_1'
    org.stripeConnectChargesEnabled = false
    assert.equal(payments.accountState(org), 'pending')
    org.stripeConnectChargesEnabled = true
    assert.equal(payments.accountState(org), 'active')
  })

  test('indisponible sans Stripe configuré ou sans module Facturation', async ({ assert }) => {
    // Stripe réel : clé vide dans `.env.test`, donc non configuré.
    const enterprise = await createEnterpriseAdminUser()
    const enterpriseOrg = await Organization.findOrFail(enterprise.organizationId)
    const unconfigured = await service()
    const unavailable = await unconfigured.settingsFor(enterpriseOrg, true)
    assert.isFalse(unavailable.available)

    swapStripeConnectService()
    const configured = await service()
    const available = await configured.settingsFor(enterpriseOrg, true)
    assert.isTrue(available.available)

    const pro = await createAdminUser('pro')
    const proOrg = await Organization.findOrFail(pro.organizationId)
    const proSettings = await configured.settingsFor(proOrg, true)
    assert.isFalse(proSettings.available)
    await assert.rejects(
      () => configured.startOnboarding(proOrg, pro),
      OnlinePaymentsUnavailableError
    )
    await proOrg.refresh()
    assert.isNull(proOrg.stripeConnectAccountId)
  })

  test('onboarding : compte créé une seule fois, lien renouvelé à chaque reprise', async ({
    assert,
  }) => {
    const stripe = swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await Organization.findOrFail(admin.organizationId)
    const payments = await service()

    const first = await payments.startOnboarding(org, admin)
    const second = await payments.startOnboarding(org, admin)

    assert.lengthOf(stripe.createdAccounts, 1)
    assert.lengthOf(stripe.accountLinks, 2)
    assert.equal(first, second)
    await org.refresh()
    assert.equal(org.stripeConnectAccountId, `acct_fake_${org.id}`)
    assert.isFalse(org.stripeConnectChargesEnabled)
    const logs = await AuditLog.query()
      .where('organizationId', org.id)
      .where('action', 'online_payments.connect')
    assert.lengthOf(logs, 1)
  })

  test('retour d’onboarding et `account.updated` reportent l’état de Stripe', async ({
    assert,
  }) => {
    swapStripeConnectService({ chargesEnabled: true, detailsSubmitted: true })
    const admin = await createEnterpriseAdminUser()
    const org = await Organization.findOrFail(admin.organizationId)
    org.stripeConnectAccountId = 'acct_pending'
    org.stripeConnectChargesEnabled = false
    await org.save()
    const payments = await service()

    await payments.refreshAccountStatus(org)
    await org.refresh()
    assert.isTrue(org.stripeConnectChargesEnabled)
    assert.isTrue(org.stripeConnectDetailsSubmitted)

    await db.transaction((trx) =>
      payments.syncAccount(
        { id: 'acct_pending', charges_enabled: false, details_submitted: true } as Stripe.Account,
        trx
      )
    )
    await org.refresh()
    assert.isFalse(org.stripeConnectChargesEnabled)

    // Un compte inconnu ne touche aucune organisation.
    await db.transaction((trx) =>
      payments.syncAccount({ id: 'acct_unknown', charges_enabled: true } as Stripe.Account, trx)
    )
    await org.refresh()
    assert.isFalse(org.stripeConnectChargesEnabled)
  })

  test('déconnexion : le compte est oublié, une seule trace, liens indisponibles', async ({
    assert,
  }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin)
    const invoice = await sentInvoice(org.id, { paymentToken: 'tok_disconnect' })
    const payments = await service()
    assert.isNotNull(await payments.paymentUrlFor(invoice, org))

    await payments.disconnect(org, admin.id)
    await payments.disconnect(org, admin.id)

    await org.refresh()
    assert.isNull(org.stripeConnectAccountId)
    assert.equal(payments.accountState(org), 'none')
    assert.isNull(await payments.paymentUrlFor(invoice, org))
    const logs = await AuditLog.query()
      .where('organizationId', org.id)
      .where('action', 'online_payments.disconnect')
    assert.lengthOf(logs, 1)
  })
})

test.group('OnlinePaymentService — lien de paiement', (group) => {
  group.each.teardown(() => restoreStripeService())

  test('ensurePaymentLink pose un jeton une fois et le garde', async ({ assert }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin)
    const invoice = await sentInvoice(org.id, { paymentToken: null })
    const payments = await service()

    const url = await payments.ensurePaymentLink(invoice, org)
    await invoice.refresh()
    const token = invoice.paymentToken
    assert.isString(token)
    assert.isAtLeast(token!.length, 40)
    assert.match(url!, new RegExp(`/pay/${token}$`))

    assert.equal(await payments.ensurePaymentLink(invoice, org), url)
    await invoice.refresh()
    assert.equal(invoice.paymentToken, token, 'un lien déjà envoyé reste valable')
  })

  test('pas de lien pour une pièce non payable ou une organisation sans encaissement', async ({
    assert,
  }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin)
    const payments = await service()

    const draft = await sentInvoice(org.id, { status: 'draft', paymentToken: null })
    assert.isNull(await payments.ensurePaymentLink(draft, org))
    const quote = await sentInvoice(org.id, { kind: 'quote', paymentToken: null })
    assert.isNull(await payments.ensurePaymentLink(quote, org))

    org.stripeConnectChargesEnabled = false
    await org.save()
    const pending = await sentInvoice(org.id, { paymentToken: null })
    assert.isNull(await payments.ensurePaymentLink(pending, org))
    await pending.refresh()
    assert.isNull(pending.paymentToken)
  })

  test('page publique : reste à régler net des avoirs, puis « payée »', async ({ assert }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin)
    const invoice = await sentInvoice(org.id, { paymentToken: 'tok_view' })
    const creditNotes = await app.container.make(CreditNoteService)
    await creditNotes.issue(
      invoice,
      { reason: 'Geste', lines: [{ label: 'Geste', quantity: 1, unitPrice: 50 }] },
      admin.id
    )
    const payments = await service()

    const payable = await payments.publicView('tok_view', false)
    assert.equal(payable.state, 'payable')
    assert.equal(payable.total, 60)
    assert.equal(payable.organizationName, org.name)

    invoice.status = 'paid'
    invoice.paidAt = DateTime.now()
    await invoice.save()
    const paid = await payments.publicView('tok_view', true)
    assert.equal(paid.state, 'paid')
    assert.isTrue(paid.returnedFromCheckout)

    await assert.rejects(() => payments.publicView('tok_inconnu', false), PaymentLinkNotFoundError)
  })

  test('checkout : session ouverte sur le compte connecté pour le reste dû', async ({ assert }) => {
    const stripe = swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin, 'acct_checkout')
    const invoice = await sentInvoice(org.id, { paymentToken: 'tok_checkout' })
    const creditNotes = await app.container.make(CreditNoteService)
    await creditNotes.issue(
      invoice,
      { reason: 'Geste', lines: [{ label: 'Geste', quantity: 1, unitPrice: 25 }] },
      admin.id
    )
    const payments = await service()

    const url = await payments.createCheckout('tok_checkout')

    assert.equal(url, 'https://checkout.stripe.test/cs_fake_1')
    assert.lengthOf(stripe.checkoutSessions, 1)
    const session = stripe.checkoutSessions[0]
    assert.equal(session.accountId, 'acct_checkout')
    assert.equal(session.amountCents, 9000, '120 € − 30 € d’avoir')
    assert.equal(session.customerEmail, 'alice@example.com')
    assert.deepEqual(session.metadata, {
      invoice_id: String(invoice.id),
      organization_id: String(org.id),
    })
    await invoice.refresh()
    assert.equal(invoice.stripeCheckoutSessionId, 'cs_fake_1')
  })

  test('checkout refusé : facture non payable, organisation sans encaissement, jeton inconnu', async ({
    assert,
  }) => {
    const stripe = swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin)
    await sentInvoice(org.id, { status: 'paid', paymentToken: 'tok_paid' })
    await sentInvoice(org.id, { paymentToken: 'tok_ok' })
    const payments = await service()

    await assert.rejects(() => payments.createCheckout('tok_paid'), InvoiceNotPayableError)
    await assert.rejects(() => payments.createCheckout('tok_absent'), PaymentLinkNotFoundError)

    org.stripeConnectChargesEnabled = false
    await org.save()
    await assert.rejects(() => payments.createCheckout('tok_ok'), OnlinePaymentsUnavailableError)

    assert.lengthOf(stripe.checkoutSessions, 0)
  })
})

test.group('OnlinePaymentService — règlement par le webhook', (group) => {
  group.each.teardown(() => restoreStripeService())

  test('une session payée règle la facture, journalise et prévient les admins', async ({
    assert,
  }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin, 'acct_paid')
    const invoice = await sentInvoice(org.id)

    await completeCheckout(
      stripeInvoiceCheckoutSession({
        invoiceId: invoice.id,
        organizationId: org.id,
        paymentIntent: 'pi_42',
      }),
      'acct_paid'
    )

    await invoice.refresh()
    assert.equal(invoice.status, 'paid')
    assert.equal(invoice.paymentMethod, 'online')
    assert.equal(invoice.stripeCheckoutSessionId, 'cs_invoice_test')
    assert.equal(invoice.stripePaymentIntentId, 'pi_42')
    assert.isNotNull(invoice.paidAt)

    const log = await AuditLog.query()
      .where('action', 'invoice.paid_online')
      .where('entityId', invoice.id)
      .firstOrFail()
    assert.equal(log.metadata?.paymentIntentId, 'pi_42')
    const notifications = await Notification.query()
      .where('organizationId', org.id)
      .where('type', 'invoice.paid_online')
    assert.deepEqual(
      notifications.map((notification) => notification.userId),
      [admin.id]
    )
  })

  test('rejeu du même événement : rien n’est réécrit ni renotifié', async ({ assert }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin, 'acct_replay')
    const invoice = await sentInvoice(org.id)
    const session = stripeInvoiceCheckoutSession({ invoiceId: invoice.id, organizationId: org.id })

    await completeCheckout(session, 'acct_replay')
    await invoice.refresh()
    const paidAt = invoice.paidAt!.toMillis()

    await completeCheckout(session, 'acct_replay')

    await invoice.refresh()
    assert.equal(invoice.paidAt!.toMillis(), paidAt)
    assert.lengthOf(
      await AuditLog.query().where('action', 'invoice.paid_online').where('entityId', invoice.id),
      1
    )
    assert.lengthOf(
      await Notification.query()
        .where('organizationId', org.id)
        .where('type', 'invoice.paid_online'),
      1
    )
  })

  test('ignorés : session non payée, compte inconnu, facture d’une autre organisation', async ({
    assert,
  }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin, 'acct_mine')
    const other = await createEnterpriseAdminUser()
    const otherOrg = await connectedOrg(other, 'acct_other')
    const invoice = await sentInvoice(org.id)
    const foreignInvoice = await sentInvoice(otherOrg.id)

    // Prélèvement SEPA en cours : on attend l'événement asynchrone.
    await completeCheckout(
      stripeInvoiceCheckoutSession({
        invoiceId: invoice.id,
        organizationId: org.id,
        paymentStatus: 'unpaid',
      }),
      'acct_mine'
    )
    await completeCheckout(
      stripeInvoiceCheckoutSession({ invoiceId: invoice.id, organizationId: org.id }),
      'acct_inconnu'
    )
    // Métadonnées qui visent la facture d'une autre organisation.
    await completeCheckout(
      stripeInvoiceCheckoutSession({ invoiceId: foreignInvoice.id, organizationId: otherOrg.id }),
      'acct_mine'
    )

    await invoice.refresh()
    await foreignInvoice.refresh()
    assert.equal(invoice.status, 'sent')
    assert.equal(foreignInvoice.status, 'sent')
    // Transaction globale de la suite : on ne compte que les factures de ce test.
    const logs = await AuditLog.query()
      .where('action', 'invoice.paid_online')
      .whereIn('entityId', [invoice.id, foreignInvoice.id])
    assert.lengthOf(logs, 0)
  })

  test('une facture annulée ou avoirée ne revit pas', async ({ assert }) => {
    swapStripeConnectService()
    const admin = await createEnterpriseAdminUser()
    const org = await connectedOrg(admin, 'acct_dead')

    for (const status of ['cancelled', 'credited'] as const) {
      const invoice = await sentInvoice(org.id, { status })
      await completeCheckout(
        stripeInvoiceCheckoutSession({ invoiceId: invoice.id, organizationId: org.id }),
        'acct_dead'
      )
      await invoice.refresh()
      assert.equal(invoice.status, status)
      assert.isNull(invoice.paymentMethod)
    }
  })
})
