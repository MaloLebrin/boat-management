import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import Invoice from '#models/invoice'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'

/**
 * Les erreurs métier des factures ne sont plus rattrapées par
 * `InvoicesController` : elles remontent jusqu'à `app/exceptions/handler.ts`,
 * qui les traduit en flash + redirection (#1061).
 *
 * Ce fichier parcourt **chaque action** avec la facture d'une autre
 * organisation : c'est le `try/catch` qui était recopié partout, et un oubli y
 * donnait une 500. Les autres erreurs (facture figée, devis déjà converti…)
 * gardent leurs tests d'origine, inchangés, dans les fichiers voisins.
 */

interface ForeignInvoiceRequest {
  action: string
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  path: (id: number) => string
  form?: Record<string, unknown>
}

const REQUESTS: ForeignInvoiceRequest[] = [
  { action: 'show', method: 'get', path: (id) => `/invoices/${id}` },
  { action: 'edit', method: 'get', path: (id) => `/invoices/${id}/edit` },
  { action: 'downloadPdf', method: 'get', path: (id) => `/invoices/${id}/pdf` },
  {
    action: 'update',
    method: 'put',
    path: (id) => `/invoices/${id}`,
    form: {
      'kind': 'invoice',
      'issuedAt': '2026-07-05',
      'taxRate': 20,
      'lines[0][label]': 'Location semaine',
      'lines[0][quantity]': 1,
      'lines[0][unitPrice]': 100,
    },
  },
  {
    action: 'updatePayment',
    method: 'patch',
    path: (id) => `/invoices/${id}/payment`,
    form: { paidAt: '2026-07-06' },
  },
  { action: 'destroy', method: 'delete', path: (id) => `/invoices/${id}` },
  { action: 'send', method: 'post', path: (id) => `/invoices/${id}/send` },
  { action: 'convert', method: 'post', path: (id) => `/invoices/${id}/convert` },
  { action: 'markPaid', method: 'post', path: (id) => `/invoices/${id}/pay` },
  { action: 'createPaymentLink', method: 'post', path: (id) => `/invoices/${id}/payment-link` },
]

test.group("Factures — la facture d'une autre organisation, action par action", (group) => {
  group.each.setup(() => truncateDb())

  for (const { action, method, path, form } of REQUESTS) {
    test(`${action} : flash « introuvable » et retour à la liste, jamais une 500`, async ({
      client,
      assert,
    }) => {
      const owner = await createEnterpriseAdminUser()
      const invoice = await InvoiceFactory.merge({ organizationId: owner.organizationId! })
        .apply('invoice')
        .create()
      // Relue en base : l'instance de la fabrique n'a pas les valeurs par défaut.
      const stored = await Invoice.findOrFail(invoice.id)
      const before = stored.serialize()
      const attacker = await createEnterpriseAdminUser()

      const request = client[method](path(invoice.id)).loginAs(attacker).redirects(0)
      const response = await (form ? request.form(form) : request)

      response.assertStatus(302)
      response.assertHeader('location', '/invoices')
      response.assertFlashMessage('error', 'Invoice not found.')

      // Rien n'a été écrit sur la facture visée.
      const after = await Invoice.findOrFail(invoice.id)
      assert.deepEqual(after.serialize(), before)
    })
  }

  test('un identifiant qui ne correspond à aucune facture donne le même refus', async ({
    client,
  }) => {
    const user = await createEnterpriseAdminUser()

    const response = await client.post('/invoices/987654/pay').loginAs(user).redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/invoices')
    response.assertFlashMessage('error', 'Invoice not found.')
  })
})
