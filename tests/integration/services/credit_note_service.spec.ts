import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import AuditLog from '#models/audit_log'
import Invoice from '#models/invoice'
import InvoiceLine from '#models/invoice_line'
import CreditNoteService from '#services/credit_note_service'
import {
  CannotIssueCreditNoteError,
  CreditNoteAmountError,
  CreditNoteLinesRequiredError,
  InvoiceNotFoundError,
} from '#exceptions/invoice_errors'
import { InvoiceFactory } from '#database/factories/invoice_factory'
import { InvoiceLineFactory } from '#database/factories/invoice_line_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'

/**
 * `CreditNoteService` (#877), testé en direct (#1070) : la règle comptable —
 * la somme des avoirs ne dépasse jamais le total de la facture, et l'atteindre
 * solde la facture — ne dépend que de ce service.
 *
 * Facture de référence : une ligne de 100 € HT, TVA 20 % → 120 € TTC.
 */

async function issuedInvoice(
  overrides: Partial<Pick<Invoice, 'status' | 'kind' | 'organizationId'>> = {}
): Promise<Invoice> {
  const organizationId =
    overrides.organizationId ?? (await OrganizationFactory.create().then((org) => org.id))
  // Les états d'une fabrique s'appliquent après `merge()` : les surcharges de
  // statut ou de nature se posent donc après la création.
  const invoice = await InvoiceFactory.apply('invoice')
    .apply('sent')
    .merge({ organizationId })
    .create()
  if (overrides.status !== undefined || overrides.kind !== undefined) {
    invoice.merge({
      status: overrides.status ?? invoice.status,
      kind: overrides.kind ?? invoice.kind,
    })
    await invoice.save()
  }
  await InvoiceLineFactory.merge({ invoiceId: invoice.id, label: 'Location journée' }).create()
  return invoice
}

function line(unitPrice: number, label = 'Geste commercial') {
  return { label, quantity: 1, unitPrice }
}

async function creditNotesOf(invoice: Invoice): Promise<Invoice[]> {
  return Invoice.query()
    .where('creditedInvoiceId', invoice.id)
    .where('kind', 'credit_note')
    .orderBy('id', 'asc')
}

test.group('CreditNoteService — avoir total', () => {
  test('sans lignes, l’avoir reprend la facture en miroir et la solde', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)

    const note = await service.issue(invoice, { reason: '  Annulation client  ' }, null)

    assert.equal(note.kind, 'credit_note')
    assert.match(note.number, /^AV-/)
    assert.equal(note.status, 'sent')
    assert.equal(note.creditedInvoiceId, invoice.id)
    assert.equal(note.organizationId, invoice.organizationId)
    assert.equal(note.notes, 'Annulation client')
    assert.equal(Number(note.subtotal), 100)
    assert.equal(Number(note.taxAmount), 20)
    assert.equal(Number(note.total), 120)
    assert.equal(note.currency, invoice.currency)

    const lines = await InvoiceLine.query().where('invoiceId', note.id)
    assert.lengthOf(lines, 1)
    assert.equal(lines[0].label, 'Location journée')
    assert.equal(Number(lines[0].amount), 100)

    await invoice.refresh()
    assert.equal(invoice.status, 'credited')
    assert.equal(await service.creditedTotal(invoice), 120)
  })

  test('une facture payée peut être avoirée : le remboursement se suit sur l’avoir', async ({
    assert,
  }) => {
    const invoice = await issuedInvoice({ status: 'paid' })
    const service = await app.container.make(CreditNoteService)

    await service.issue(invoice, { reason: 'Remboursement' }, null)

    await invoice.refresh()
    assert.equal(invoice.status, 'credited')
  })

  test('l’émission est journalisée avec le total et le caractère complet', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)

    const note = await service.issue(invoice, { reason: 'Annulation' }, null)

    const log = await AuditLog.query()
      .where('action', 'invoice.credit_note_issued')
      .where('entityId', invoice.id)
      .firstOrFail()
    assert.equal(log.organizationId, invoice.organizationId)
    assert.containSubset(log.metadata, {
      creditNoteId: note.id,
      creditNoteNumber: note.number,
      full: true,
    })
  })
})

test.group('CreditNoteService — avoirs partiels', () => {
  test('deux avoirs partiels soldent la facture au second, pas au premier', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)

    const first = await service.issue(invoice, { reason: 'Retard', lines: [line(50)] }, null)
    await invoice.refresh()
    assert.equal(Number(first.total), 60)
    assert.equal(invoice.status, 'sent')
    assert.equal(await service.creditedTotal(invoice), 60)

    const second = await service.issue(invoice, { reason: 'Solde', lines: [line(50)] }, null)
    await invoice.refresh()
    assert.equal(invoice.status, 'credited')
    assert.equal(await service.creditedTotal(invoice), 120)
    assert.notEqual(first.number, second.number, 'chaque avoir a son numéro')
  })

  test('un avoir au-delà du reste est refusé, sans rien écrire', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)
    await service.issue(invoice, { reason: 'Retard', lines: [line(50)] }, null)

    // Reste : 60 € TTC. 60 € HT → 72 € TTC, au-delà.
    await assert.rejects(
      () => service.issue(invoice, { reason: 'Trop', lines: [line(60)] }, null),
      CreditNoteAmountError
    )

    assert.lengthOf(await creditNotesOf(invoice), 1)
    assert.equal(await service.creditedTotal(invoice), 60)
  })

  test('un avoir de montant nul ou négatif est refusé', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)

    await assert.rejects(
      () => service.issue(invoice, { reason: 'Zéro', lines: [line(0)] }, null),
      CreditNoteAmountError
    )
    await assert.rejects(
      () => service.issue(invoice, { reason: 'Négatif', lines: [line(-10)] }, null),
      CreditNoteAmountError
    )
    assert.lengthOf(await creditNotesOf(invoice), 0)
  })

  test('après un avoir partiel, le miroir total est refusé : il dépasserait le reste', async ({
    assert,
  }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)
    await service.issue(invoice, { reason: 'Retard', lines: [line(10)] }, null)

    await assert.rejects(
      () => service.issue(invoice, { reason: 'Tout' }, null),
      CreditNoteLinesRequiredError
    )
    assert.lengthOf(await creditNotesOf(invoice), 1)
  })
})

test.group('CreditNoteService — pièces non avoirables', () => {
  for (const [label, overrides] of [
    ['un brouillon', { status: 'draft' as const }],
    ['une facture annulée', { status: 'cancelled' as const }],
    ['un devis', { kind: 'quote' as const }],
  ] as const) {
    test(`${label} ne reçoit pas d’avoir`, async ({ assert }) => {
      const invoice = await issuedInvoice(overrides)
      const service = await app.container.make(CreditNoteService)

      await assert.rejects(
        () => service.issue(invoice, { reason: 'Non' }, null),
        CannotIssueCreditNoteError
      )
      assert.lengthOf(await creditNotesOf(invoice), 0)
    })
  }

  test('une facture déjà entièrement avoirée ne reçoit pas d’avoir de plus', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)
    await service.issue(invoice, { reason: 'Annulation' }, null)

    await assert.rejects(
      () => service.issue(invoice, { reason: 'Encore', lines: [line(1)] }, null),
      CannotIssueCreditNoteError
    )
    assert.lengthOf(await creditNotesOf(invoice), 1)
  })

  test('une facture disparue est introuvable', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const service = await app.container.make(CreditNoteService)
    await InvoiceLine.query().where('invoiceId', invoice.id).delete()
    await Invoice.query().where('id', invoice.id).delete()

    await assert.rejects(
      () => service.issue(invoice, { reason: 'Fantôme' }, null),
      InvoiceNotFoundError
    )
  })
})

test.group('CreditNoteService — creditedTotal', () => {
  test('ne compte que les avoirs de cette facture', async ({ assert }) => {
    const invoice = await issuedInvoice()
    const sibling = await issuedInvoice({ organizationId: invoice.organizationId })
    const service = await app.container.make(CreditNoteService)

    await service.issue(sibling, { reason: 'Autre facture' }, null)
    assert.equal(await service.creditedTotal(invoice), 0)

    await service.issue(invoice, { reason: 'Celle-ci', lines: [line(25)] }, null)
    assert.equal(await service.creditedTotal(invoice), 30)
  })
})
