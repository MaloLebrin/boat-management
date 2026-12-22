import { InvoiceFactory } from '#database/factories/invoice_factory'
import Client from '#models/client'
import type { InvoiceKind, InvoiceStatus } from '#shared/types/invoice'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { truncateDb } from '#tests/utils/db'
import { test } from '@japa/runner'

const REAL_NAME = 'Bob Dylan'

/**
 * Pièces de facturation d'un client anonymisé (#1235) : ce qui n'a pas de valeur
 * comptable perd le nom, le reste est figé (#717).
 */
test.group('Client anonymize — devis et factures (functional)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    swapFakeCloudinary()
    return () => restoreCloudinary()
  })

  async function setup() {
    const user = await createEnterpriseAdminUser()
    const record = await Client.create({
      organizationId: user.organizationId!,
      firstName: 'Bob',
      lastName: 'Dylan',
      status: 'active',
    })
    let sequence = 0
    const invoice = (
      kind: InvoiceKind,
      status: InvoiceStatus,
      extra: { sourceQuoteId?: number; clientId?: number } = {}
    ) =>
      InvoiceFactory.merge({
        organizationId: user.organizationId!,
        clientId: record.id,
        clientName: REAL_NAME,
        number: `TEST-${String(++sequence).padStart(6, '0')}`,
        kind,
        status,
        ...extra,
      }).create()
    return { user, record, invoice }
  }

  test('erases the name on draft invoices and unconverted quotes', async ({ client, assert }) => {
    const { user, record, invoice } = await setup()
    const erased = [
      await invoice('invoice', 'draft'),
      await invoice('quote', 'draft'),
      await invoice('quote', 'sent'),
      await invoice('quote', 'cancelled'),
    ]

    await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

    await record.refresh()
    assert.isNotNull(record.anonymizedAt)
    for (const document of erased) {
      await document.refresh()
      assert.equal(document.clientName, record.fullName, `${document.kind} ${document.status}`)
      assert.equal(document.clientId, record.id)
    }
  })

  test('keeps the name on issued invoices, credit notes and converted quotes', async ({
    client,
    assert,
  }) => {
    const { user, record, invoice } = await setup()
    const convertedQuote = await invoice('quote', 'sent')
    const kept = [
      convertedQuote,
      await invoice('invoice', 'sent', { sourceQuoteId: convertedQuote.id }),
      await invoice('invoice', 'paid'),
      await invoice('invoice', 'overdue'),
      await invoice('invoice', 'cancelled'),
      await invoice('invoice', 'credited'),
      await invoice('credit_note', 'sent'),
    ]

    await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

    await record.refresh()
    assert.isNotNull(record.anonymizedAt)
    for (const document of kept) {
      await document.refresh()
      assert.equal(document.clientName, REAL_NAME, `${document.kind} ${document.status}`)
    }
  })

  test('leaves the documents of other clients untouched', async ({ client, assert }) => {
    const { user, record, invoice } = await setup()
    const bystander = await Client.create({
      organizationId: user.organizationId!,
      firstName: 'By',
      lastName: 'Stander',
      status: 'active',
    })
    const other = await invoice('quote', 'draft', { clientId: bystander.id })

    await client.post(`/clients/${record.id}/anonymize`).loginAs(user).redirects(0)

    await other.refresh()
    assert.equal(other.clientName, REAL_NAME)
  })
})
