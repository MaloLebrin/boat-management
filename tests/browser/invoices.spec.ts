import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import Invoice from '#models/invoice'
import { ClientFactory } from '#database/factories/client_factory'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import { InvoiceLineFactory } from '#database/factories/invoice_line_factory'
import { createEnterpriseAdminUser } from '#tests/browser/helpers'
import { field } from '#tests/browser/rental_helpers'
import { truncateDb } from '#tests/utils/db'

async function decor() {
  const user = await createEnterpriseAdminUser()
  const client = await ClientFactory.merge({
    organizationId: user.organizationId!,
    firstName: 'Camille',
    lastName: 'Voile',
    email: 'camille@example.com',
    status: 'active',
  }).create()
  return { user, client }
}

/** Une facture de 100 € HT, 120 € TTC, au nom de Camille Voile. */
async function decorWithInvoice(status: 'draft' | 'sent') {
  const { user, client } = await decor()
  const invoice = await InvoiceFactory.apply('invoice')
    .merge({
      organizationId: user.organizationId!,
      clientId: client.id,
      clientName: 'Camille Voile',
      status,
    })
    .create()
  await InvoiceLineFactory.merge({ invoiceId: invoice.id, label: 'Location Ondine' }).create()
  return { user, client, invoice }
}

test.group('E2E · Factures', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('créer un devis de deux lignes puis le convertir en facture', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, client } = await decor()
    await browserContext.loginAs(user)

    const page = await visit('/invoices')
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: '+ New invoice' }).click()
    await page.waitForURL('**/invoices/new')
    await field(page, 'Document type').selectOption('quote')
    await field(page, 'Client').selectOption({ label: 'Camille Voile' })
    await page.locator('input[name="label"]').fill('Location Ondine')
    await page.locator('input[name="quantity"]').fill('4')
    await page.locator('input[name="unitPrice"]').fill('200')
    await page.getByRole('button', { name: '+ Add a line' }).click()
    await page.locator('input[name="label"]').nth(1).fill('Forfait ménage')
    await page.locator('input[name="unitPrice"]').nth(1).fill('75.50')
    // 875,50 € HT, TVA 20 % : le total s'affiche avant l'enregistrement.
    await page.getByText('€1,050.60').waitFor()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByRole('button', { name: 'Convert to invoice' }).waitFor()

    const quote = await Invoice.query().preload('lines').firstOrFail()
    assert.isTrue(page.url().endsWith(`/invoices/${quote.id}`))
    assert.equal(quote.kind, 'quote')
    assert.equal(quote.clientId, client.id)
    assert.equal(Number(quote.subtotal), 875.5)
    assert.equal(Number(quote.total), 1050.6)
    assert.sameMembers(
      quote.lines.map((line) => line.label),
      ['Location Ondine', 'Forfait ménage']
    )

    await page.getByRole('button', { name: 'Convert to invoice' }).click()
    await page.getByRole('link', { name: `Created from quote ${quote.number}` }).waitFor()

    const invoice = await Invoice.findByOrFail('sourceQuoteId', quote.id)
    assert.isTrue(page.url().endsWith(`/invoices/${invoice.id}`))
    assert.equal(invoice.kind, 'invoice')
    assert.equal(invoice.status, 'draft')
    assert.notEqual(invoice.number, quote.number)
    assert.equal(Number(invoice.total), 1050.6)
  })

  test('modifier une facture en brouillon', async ({ browserContext, visit, assert }) => {
    const { user, invoice } = await decorWithInvoice('draft')
    await browserContext.loginAs(user)

    const page = await visit(`/invoices/${invoice.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Edit', exact: true }).click()
    await page.waitForURL(`**/invoices/${invoice.id}/edit`)
    await page.locator('input[name="quantity"]').fill('3')
    await field(page, 'Tax rate (%)').fill('10')
    await field(page, 'Notes (optional)').fill('Tarif négocié')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByText('Tarif négocié').waitFor()
    await page.waitForURL(`**/invoices/${invoice.id}`)

    await invoice.refresh()
    assert.equal(Number(invoice.subtotal), 300)
    assert.equal(Number(invoice.total), 330)
    assert.equal(invoice.notes, 'Tarif négocié')
    await invoice.load('lines')
    assert.lengthOf(invoice.lines, 1)
    assert.equal(Number(invoice.lines[0].quantity), 3)
  })

  test("envoyer une facture par e-mail puis l'encaisser", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { messages } = mail.fake()
    const { user, invoice } = await decorWithInvoice('draft')
    await browserContext.loginAs(user)

    const page = await visit(`/invoices/${invoice.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Send by email' }).click()
    await page.getByText('Document sent by email.').waitFor()
    // Émise, la facture ne se modifie plus.
    await page.getByRole('link', { name: 'Edit', exact: true }).waitFor({ state: 'detached' })
    messages.assertSent((message) => message.hasTo('camille@example.com'))
    await invoice.refresh()
    assert.equal(invoice.status, 'sent')
    assert.isNull(invoice.paidAt)

    await page.getByRole('button', { name: 'Mark as paid' }).click()
    await page.getByText('Invoice marked as paid.').waitFor()
    await page.getByRole('button', { name: 'Mark as paid' }).waitFor({ state: 'detached' })
    await invoice.refresh()
    assert.equal(invoice.status, 'paid')
    assert.isNotNull(invoice.paidAt)
  })

  test('émettre un avoir partiel sur une facture envoyée', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, invoice } = await decorWithInvoice('sent')
    await browserContext.loginAs(user)

    const page = await visit(`/invoices/${invoice.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Issue a credit note' }).click()
    await page.waitForURL(`**/invoices/${invoice.id}/credit-note`)
    const submit = page.getByRole('button', { name: 'Issue the credit note' })
    await page.getByLabel('Reason for the credit note').fill('Remise commerciale')
    await page.locator('input[name="unitPrice"]').fill('25')
    await page.getByText('€30.00').waitFor()
    await submit.click()
    await page.getByRole('link', { name: `Credit note for invoice ${invoice.number}` }).click()

    // Retour sur la facture : l'avoir est déduit du reste à payer.
    await page.waitForURL(`**/invoices/${invoice.id}`)
    await page.getByText('€90.00').waitFor()

    const creditNote = await Invoice.findByOrFail('creditedInvoiceId', invoice.id)
    assert.equal(creditNote.kind, 'credit_note')
    assert.equal(Number(creditNote.total), 30)
    await invoice.refresh()
    assert.equal(invoice.status, 'sent')
    assert.equal(Number(invoice.total), 120)
  })

  test('supprimer un brouillon depuis la liste', async ({ browserContext, visit, assert }) => {
    const { user, invoice } = await decorWithInvoice('draft')
    await browserContext.loginAs(user)

    const page = await visit('/invoices')
    await page.waitForLoadState('networkidle')
    await page.getByText(invoice.number).waitFor()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Delete document' })
    assert.isNotNull(await Invoice.find(invoice.id))
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByText('No invoices yet').waitFor()

    assert.isNull(await Invoice.find(invoice.id))
  })
})
