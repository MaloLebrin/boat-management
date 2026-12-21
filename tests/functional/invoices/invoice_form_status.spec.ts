import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import emitter from '@adonisjs/core/services/emitter'
import { truncateDb } from '#tests/utils/db'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import { InvoiceLineFactory } from '#database/factories/invoice_line_factory'
import AuditLog from '#models/audit_log'
import Invoice from '#models/invoice'
import InvoicePaid from '#events/invoice_paid'
import InvoiceSent from '#events/invoice_sent'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import { assertFieldErrors, assertNoFieldErrors } from '#tests/support/validation'

/**
 * Le sélecteur de statut du formulaire ne fait ni envoyer ni encaisser (#1182).
 *
 * Avant : `status: 'paid'` à la création donnait une facture payée sans
 * `paidAt`, et un brouillon passé en `sent` / `paid` par l'édition ne
 * dispatchait ni `InvoiceSent` ni `InvoicePaid` — pas d'e-mail, pas de
 * notification, pas d'audit. Ces transitions passent désormais par
 * « Envoyer par email » et « Marquer comme payée » ; le formulaire ne pose que
 * `draft` ou `cancelled`, et chaque édition est journalisée (`invoice.update`).
 */

function invoiceForm(overrides: Record<string, unknown> = {}) {
  return {
    'kind': 'invoice',
    'issuedAt': '2026-07-05',
    'taxRate': 20,
    'lines[0][label]': 'Location semaine',
    'lines[0][quantity]': 1,
    'lines[0][unitPrice]': 100,
    ...overrides,
  }
}

test.group('Factures — le formulaire ne crée ni pièce envoyée ni pièce payée', (group) => {
  group.each.setup(() => truncateDb())

  for (const status of ['sent', 'paid', 'overdue']) {
    test(`la création refuse le statut ${status}, sans rien écrire`, async ({
      client,
      assert,
      cleanup,
    }) => {
      const events = emitter.fake()
      cleanup(() => emitter.restore())
      const user = await createEnterpriseAdminUser()

      const response = await client
        .post('/invoices')
        .loginAs(user)
        .form(invoiceForm({ status }))
        .redirects(0)

      assertFieldErrors(assert, response, ['status'])
      assert.lengthOf(await Invoice.all(), 0)
      assert.lengthOf(await AuditLog.query().where('action', 'like', 'invoice.%'), 0)
      events.assertNotEmitted(InvoiceSent)
      events.assertNotEmitted(InvoicePaid)
    })
  }

  test('une facture créée en brouillon ne porte aucune date de paiement', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()

    const response = await client
      .post('/invoices')
      .loginAs(user)
      .form(invoiceForm({ status: 'draft' }))
      .redirects(0)

    assertNoFieldErrors(assert, response)
    const invoice = await Invoice.firstOrFail()
    assert.equal(invoice.status, 'draft')
    assert.isNull(invoice.paidAt)

    // La création est journalisée au nom de son auteur.
    const log = await AuditLog.query().where('action', 'invoice.create').firstOrFail()
    assert.equal(log.entityId, invoice.id)
    assert.equal(log.userId, user.id)
  })

  test('un brouillon peut naître annulé', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()

    const response = await client
      .post('/invoices')
      .loginAs(user)
      .form(invoiceForm({ status: 'cancelled' }))
      .redirects(0)

    assertNoFieldErrors(assert, response)
    const invoice = await Invoice.firstOrFail()
    assert.equal(invoice.status, 'cancelled')
    assert.isNull(invoice.paidAt)
  })
})

test.group("Factures — l'édition ne fait ni envoyer ni encaisser", (group) => {
  group.each.setup(() => truncateDb())

  async function draftInvoice(organizationId: number) {
    const invoice = await InvoiceFactory.merge({ organizationId }).apply('invoice').create()
    await InvoiceLineFactory.merge({ invoiceId: invoice.id }).create()
    return invoice
  }

  for (const status of ['sent', 'paid', 'overdue']) {
    test(`un brouillon ne passe pas en ${status} par le formulaire`, async ({
      client,
      assert,
      cleanup,
    }) => {
      const events = emitter.fake()
      cleanup(() => emitter.restore())
      const user = await createEnterpriseAdminUser()
      const invoice = await draftInvoice(user.organizationId!)

      const response = await client
        .put(`/invoices/${invoice.id}`)
        .loginAs(user)
        .form(invoiceForm({ status }))
        .redirects(0)

      assertFieldErrors(assert, response, ['status'])
      const unchanged = await Invoice.findOrFail(invoice.id)
      assert.equal(unchanged.status, 'draft')
      assert.isNull(unchanged.paidAt)
      events.assertNotEmitted(InvoiceSent)
      events.assertNotEmitted(InvoicePaid)
      assert.lengthOf(await AuditLog.query().where('action', 'invoice.update'), 0)
    })
  }

  test("l'édition d'un brouillon est journalisée au nom de son auteur", async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const user = await createEnterpriseAdminUser()
    const invoice = await draftInvoice(user.organizationId!)

    const response = await client
      .put(`/invoices/${invoice.id}`)
      .loginAs(user)
      .form(invoiceForm({ 'status': 'draft', 'lines[0][unitPrice]': 250 }))
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/invoices/${invoice.id}`)
    const updated = await Invoice.findOrFail(invoice.id)
    assert.equal(Number(updated.subtotal), 250)

    const log = await AuditLog.query().where('action', 'invoice.update').firstOrFail()
    assert.equal(log.organizationId, user.organizationId!)
    assert.equal(log.userId, user.id)
    assert.equal(log.entityType, 'invoice')
    assert.equal(log.entityId, invoice.id)
    // Statut inchangé : la ligne ne porte pas de transition.
    assert.notProperty(log.metadata ?? {}, 'previousStatus')
    events.assertNotEmitted(InvoiceSent)
    events.assertNotEmitted(InvoicePaid)
  })

  test("l'annulation d'un brouillon est journalisée avec sa transition", async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const invoice = await draftInvoice(user.organizationId!)

    await client
      .put(`/invoices/${invoice.id}`)
      .loginAs(user)
      .form(invoiceForm({ status: 'cancelled' }))
      .redirects(0)

    const updated = await Invoice.findOrFail(invoice.id)
    assert.equal(updated.status, 'cancelled')
    assert.isNull(updated.paidAt)

    const log = await AuditLog.query().where('action', 'invoice.update').firstOrFail()
    assert.include(log.metadata ?? {}, { previousStatus: 'draft', status: 'cancelled' })
  })

  test('un devis déjà envoyé, édité sans statut, reste envoyé et ne se renvoie pas', async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const user = await createEnterpriseAdminUser()
    const quote = await InvoiceFactory.merge({ organizationId: user.organizationId! })
      .apply('sent')
      .create()
    await InvoiceLineFactory.merge({ invoiceId: quote.id }).create()

    const response = await client
      .put(`/invoices/${quote.id}`)
      .loginAs(user)
      .form(invoiceForm({ 'kind': 'quote', 'lines[0][unitPrice]': 80 }))
      .redirects(0)

    assertNoFieldErrors(assert, response)
    const updated = await Invoice.findOrFail(quote.id)
    assert.equal(updated.status, 'sent')
    events.assertNotEmitted(InvoiceSent)
    assert.lengthOf(await AuditLog.query().where('action', 'invoice.update'), 1)
  })

  test("un enregistrement sans changement n'écrit aucune ligne d'audit", async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await client.post('/invoices').loginAs(user).form(invoiceForm()).redirects(0)
    const invoice = await Invoice.firstOrFail()

    const response = await client
      .put(`/invoices/${invoice.id}`)
      .loginAs(user)
      .form(invoiceForm())
      .redirects(0)

    assertNoFieldErrors(assert, response)
    assert.lengthOf(await AuditLog.query().where('action', 'invoice.update'), 0)
  })

  test("l'envoi et le paiement passent par leurs boutons, qui dispatchent et journalisent", async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const user = await createEnterpriseAdminUser()
    const invoice = await draftInvoice(user.organizationId!)

    await client.post(`/invoices/${invoice.id}/pay`).loginAs(user).redirects(0)

    const paid = await Invoice.findOrFail(invoice.id)
    assert.equal(paid.status, 'paid')
    assert.isNotNull(paid.paidAt)
    events.assertEmitted(InvoicePaid)
    assert.lengthOf(await AuditLog.query().where('action', 'invoice.mark_paid'), 1)
  })
})

test.group('Factures — « Marquer comme envoyée » émet sans e-mail', (group) => {
  group.each.setup(() => truncateDb())

  test('un brouillon de facture passe à envoyée : InvoiceSent, audit manuel, aucun e-mail', async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    const { mails } = mail.fake()
    cleanup(() => {
      emitter.restore()
      mail.restore()
    })
    const user = await createEnterpriseAdminUser()
    const invoice = await InvoiceFactory.merge({ organizationId: user.organizationId! })
      .apply('invoice')
      .create()

    const response = await client
      .post(`/invoices/${invoice.id}/mark-sent`)
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('success', 'Document marked as sent.')
    const sent = await Invoice.findOrFail(invoice.id)
    assert.equal(sent.status, 'sent')
    assert.isNull(sent.paidAt)
    events.assertEmitted(InvoiceSent)
    mails.assertNoneSent()

    const log = await AuditLog.query().where('action', 'invoice.send').firstOrFail()
    assert.equal(log.userId, user.id)
    assert.include(log.metadata ?? {}, { manual: true })
  })

  test("un devis passe à envoyé sans prévenir de portail (pas d'InvoiceSent)", async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())
    const user = await createEnterpriseAdminUser()
    const quote = await InvoiceFactory.merge({ organizationId: user.organizationId! }).create()

    await client.post(`/invoices/${quote.id}/mark-sent`).loginAs(user).redirects(0)

    const reloaded = await Invoice.findOrFail(quote.id)
    assert.equal(reloaded.status, 'sent')
    events.assertNotEmitted(InvoiceSent)
  })

  for (const state of ['sent', 'paid'] as const) {
    test(`une facture ${state} est refusée, sans audit ni événement`, async ({
      client,
      assert,
      cleanup,
    }) => {
      const events = emitter.fake()
      cleanup(() => emitter.restore())
      const user = await createEnterpriseAdminUser()
      const invoice = await InvoiceFactory.merge({ organizationId: user.organizationId! })
        .apply('invoice')
        .apply(state)
        .create()

      const response = await client
        .post(`/invoices/${invoice.id}/mark-sent`)
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      response.assertFlashMessage('error', 'Only a draft can be marked as sent.')
      const reloaded = await Invoice.findOrFail(invoice.id)
      assert.equal(reloaded.status, state)
      assert.lengthOf(await AuditLog.query().where('action', 'invoice.send'), 0)
      events.assertNotEmitted(InvoiceSent)
    })
  }

  test("la pièce d'une autre organisation n'est pas touchée", async ({ client, assert }) => {
    const owner = await createEnterpriseAdminUser()
    const invoice = await InvoiceFactory.merge({ organizationId: owner.organizationId! })
      .apply('invoice')
      .create()
    const attacker = await createEnterpriseAdminUser()

    const response = await client
      .post(`/invoices/${invoice.id}/mark-sent`)
      .loginAs(attacker)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/invoices')
    const reloaded = await Invoice.findOrFail(invoice.id)
    assert.equal(reloaded.status, 'draft')
  })
})
