import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import Invoice from '#models/invoice'
import InvoiceLine from '#models/invoice_line'
import InvoiceService from '#services/invoice_service'
import AuditLog from '#models/audit_log'
import InvoicePaid from '#events/invoice_paid'
import emitter from '@adonisjs/core/services/emitter'
import { InvoiceAlreadyPaidError } from '#exceptions/invoice_errors'
import { createAdminUser, createEnterpriseAdminUser } from '#tests/functional/helpers'

interface InvoiceOpts {
  kind?: 'quote' | 'invoice'
  number?: string
  status?: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled'
  dueAt?: string | null
  paidAt?: string | null
  sourceQuoteId?: number | null
}

async function createDocument(organizationId: number, opts: InvoiceOpts = {}) {
  const invoice = await Invoice.create({
    organizationId,
    clientId: null,
    kind: opts.kind ?? 'quote',
    number: opts.number ?? 'DEV-000001',
    clientName: 'Alice Martin',
    status: opts.status ?? 'draft',
    issuedAt: DateTime.fromISO('2026-01-01'),
    dueAt: opts.dueAt ? DateTime.fromISO(opts.dueAt) : null,
    paidAt: opts.paidAt ? DateTime.fromISO(opts.paidAt) : null,
    sourceQuoteId: opts.sourceQuoteId ?? null,
    subtotal: '100.00',
    taxRate: '20.00',
    taxAmount: '20.00',
    total: '120.00',
    currency: 'EUR',
  })
  await InvoiceLine.create({
    invoiceId: invoice.id,
    label: 'Location',
    quantity: '1',
    unitPrice: '100.00',
    amount: '100.00',
    position: 0,
  })
  return invoice
}

test.group('Invoice lifecycle (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('converts a quote into a new invoice linked to the origin', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const quote = await createDocument(user.organizationId!, { kind: 'quote' })

    const response = await client.post(`/invoices/${quote.id}/convert`).loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('success', 'Quote converted to invoice.')

    const created = await Invoice.query()
      .where('kind', 'invoice')
      .where('sourceQuoteId', quote.id)
      .preload('lines')
      .firstOrFail()

    assert.match(created.number, /^FAC-\d{6}$/)
    assert.equal(created.status, 'draft')
    assert.equal(created.clientName, 'Alice Martin')
    assert.equal(created.total, '120.00')
    assert.lengthOf(created.lines, 1)
    assert.equal(created.lines[0].label, 'Location')
    // The redirect points to the new invoice, not the quote.
    response.assertHeader('location', `/invoices/${created.id}`)
  })

  test('refuses to convert a document that is not a quote', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const invoice = await createDocument(user.organizationId!, {
      kind: 'invoice',
      number: 'FAC-000001',
    })

    const response = await client.post(`/invoices/${invoice.id}/convert`).loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('error', 'Only quotes can be converted to an invoice.')
    // No invoice was created from it.
    const converted = await Invoice.query().where('sourceQuoteId', invoice.id)
    assert.lengthOf(converted, 0)
  })

  test('refuses to convert the same quote twice', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const quote = await createDocument(user.organizationId!, { kind: 'quote' })

    await client.post(`/invoices/${quote.id}/convert`).loginAs(user).redirects(0)
    const second = await client.post(`/invoices/${quote.id}/convert`).loginAs(user).redirects(0)

    second.assertStatus(302)
    second.assertFlashMessage('error', 'This quote has already been converted to an invoice.')

    const converted = await Invoice.query().where('sourceQuoteId', quote.id)
    assert.lengthOf(converted, 1)
  })

  test('conversion is org-scoped (IDOR)', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const other = await createEnterpriseAdminUser()
    const foreignQuote = await createDocument(other.organizationId!, { kind: 'quote' })

    const response = await client
      .post(`/invoices/${foreignQuote.id}/convert`)
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/invoices')
    const converted = await Invoice.query().where('sourceQuoteId', foreignQuote.id)
    assert.lengthOf(converted, 0)
  })

  test('marks an invoice as paid and stamps the payment date', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const invoice = await createDocument(user.organizationId!, {
      kind: 'invoice',
      number: 'FAC-000001',
      status: 'sent',
    })

    const response = await client.post(`/invoices/${invoice.id}/pay`).loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('success', 'Invoice marked as paid.')
    await invoice.refresh()
    assert.equal(invoice.status, 'paid')
    assert.isNotNull(invoice.paidAt)
  })

  test('a second « mark paid » keeps paidAt, writes nothing and notifies once (#1183)', async ({
    client,
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())

    const user = await createEnterpriseAdminUser()
    const invoice = await createDocument(user.organizationId!, {
      kind: 'invoice',
      number: 'FAC-000001',
      status: 'sent',
    })

    await client.post(`/invoices/${invoice.id}/pay`).loginAs(user).redirects(0)
    await invoice.refresh()
    const firstPaidAt = invoice.paidAt!.toISO()
    assert.isNotNull(invoice.updatedAt)
    const firstUpdatedAt = invoice.updatedAt!.toISO()

    // Double clic, onglet resté ouvert, appel direct : le serveur refuse.
    const response = await client.post(`/invoices/${invoice.id}/pay`).loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('error', 'This invoice has already been paid.')
    await invoice.refresh()
    assert.equal(invoice.status, 'paid')
    assert.equal(invoice.paidAt!.toISO(), firstPaidAt)
    assert.equal(invoice.updatedAt!.toISO(), firstUpdatedAt)
    assert.lengthOf(
      events.all().filter(({ event }) => event === InvoicePaid),
      1
    )
    const logs = await AuditLog.query().where('action', 'invoice.mark_paid')
    assert.lengthOf(logs, 1)
  })

  test('the service refuses an invoice already paid, without event (#1183)', async ({
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())

    const user = await createEnterpriseAdminUser()
    const invoice = await createDocument(user.organizationId!, {
      kind: 'invoice',
      number: 'FAC-000002',
      status: 'paid',
      paidAt: '2026-01-10',
    })
    const service = await app.container.make(InvoiceService)

    await assert.rejects(
      () => service.markAsPaid(invoice, undefined, user.id),
      InvoiceAlreadyPaidError
    )

    await invoice.refresh()
    assert.equal(invoice.paidAt!.toISODate(), '2026-01-10')
    events.assertNotEmitted(InvoicePaid)
  })

  test('two simultaneous « mark paid » : one wins, the other is refused, one event (#1183)', async ({
    assert,
    cleanup,
  }) => {
    const events = emitter.fake()
    cleanup(() => emitter.restore())

    const user = await createEnterpriseAdminUser()
    const created = await createDocument(user.organizationId!, {
      kind: 'invoice',
      number: 'FAC-000003',
      status: 'sent',
    })
    // Deux requêtes = deux instances chargées avant toute écriture, toutes deux `sent`.
    const first = await Invoice.findOrFail(created.id)
    const second = await Invoice.findOrFail(created.id)
    const service = await app.container.make(InvoiceService)

    const results = await Promise.allSettled([
      service.markAsPaid(first, undefined, user.id),
      service.markAsPaid(second, undefined, user.id),
    ])

    assert.lengthOf(
      results.filter((r) => r.status === 'fulfilled'),
      1
    )
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    assert.lengthOf(rejected, 1)
    assert.instanceOf(rejected[0].reason, InvoiceAlreadyPaidError)
    assert.lengthOf(
      events.all().filter(({ event }) => event === InvoicePaid),
      1
    )
    assert.lengthOf(await AuditLog.query().where('action', 'invoice.mark_paid'), 1)
  })

  test('refuses to mark a quote as paid', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const quote = await createDocument(user.organizationId!, { kind: 'quote' })

    const response = await client.post(`/invoices/${quote.id}/pay`).loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertFlashMessage('error', 'This document cannot be marked as paid.')
    await quote.refresh()
    assert.equal(quote.status, 'draft')
    assert.isNull(quote.paidAt)
  })

  test('lifecycle actions are blocked for non-enterprise plans', async ({ client }) => {
    const user = await createAdminUser() // pro
    const quote = await createDocument(user.organizationId!, { kind: 'quote' })

    const response = await client.post(`/invoices/${quote.id}/convert`).loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/settings/billing')
  })

  test('markOverdueInvoices flips only sent, unpaid, past-due invoices', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    const orgId = user.organizationId!

    const overdue = await createDocument(orgId, {
      kind: 'invoice',
      number: 'FAC-000001',
      status: 'sent',
      dueAt: '2026-01-15',
    })
    const draftPastDue = await createDocument(orgId, {
      kind: 'invoice',
      number: 'FAC-000002',
      status: 'draft',
      dueAt: '2026-01-15',
    })
    const futureDue = await createDocument(orgId, {
      kind: 'invoice',
      number: 'FAC-000003',
      status: 'sent',
      dueAt: '2026-12-31',
    })
    const alreadyPaid = await createDocument(orgId, {
      kind: 'invoice',
      number: 'FAC-000004',
      status: 'sent',
      dueAt: '2026-01-15',
      paidAt: '2026-01-10',
    })

    const service = await app.container.make(InvoiceService)
    const updated = await service.markOverdueInvoices(DateTime.fromISO('2026-06-01'))

    assert.equal(updated, 1)
    await overdue.refresh()
    await draftPastDue.refresh()
    await futureDue.refresh()
    await alreadyPaid.refresh()
    assert.equal(overdue.status, 'overdue')
    assert.equal(draftPastDue.status, 'draft')
    assert.equal(futureDue.status, 'sent')
    assert.equal(alreadyPaid.status, 'sent')
  })
})
