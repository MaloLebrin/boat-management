import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import type { InvoiceDetail, InvoicesPaginated } from '../../shared/types/invoice'

/**
 * Module CRM & Facturation résilié (#1184) : les factures restent consultables
 * (`readOnly: true`), mais aucune action d'écriture ne doit s'afficher — les
 * routes visées sont derrière `requireModulePlan` et renverraient vers
 * `/settings/billing` sans explication.
 */
vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({ formatCurrency: (v: number) => `${v} €` }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDate: (s: string) => s, formatDateTime: (s: string) => s }),
}))

import InvoiceShow from '../../inertia/pages/invoices/show.vue'
import InvoicesIndex from '../../inertia/pages/invoices/index.vue'

function makeInvoice(overrides: Partial<InvoiceDetail> = {}): InvoiceDetail {
  return {
    id: 42,
    kind: 'invoice',
    number: 'FAC-000001',
    status: 'sent',
    clientId: null,
    clientName: 'Alice Martin',
    reservationId: null,
    issuedAt: '2026-07-05',
    dueAt: null,
    paidAt: null,
    paymentMethod: null,
    sourceQuoteId: null,
    creditedInvoiceId: null,
    subtotal: 100,
    taxRate: 20,
    taxAmount: 20,
    total: 120,
    currency: 'EUR',
    createdAt: null,
    notes: null,
    lines: [],
    sourceQuote: null,
    convertedInvoice: null,
    reservationBoatId: null,
    onlinePaymentUrl: null,
    creditedInvoice: null,
    creditNotes: [],
    creditedTotal: 0,
    balanceDue: 0,
    ...overrides,
  }
}

const SHOW_STUBS = {
  InvoiceStatusBadge: { template: '<span />' },
  InvoiceDetailsCard: { template: '<div />' },
  InvoiceLinesCard: { template: '<div />' },
  InvoicePaymentCard: { template: '<div data-payment-card />' },
  InvoiceCreditNotesCard: { template: '<div />' },
  InvoiceRemindersCard: { template: '<div />' },
  InvoiceOnlinePaymentCard: { template: '<div />' },
}

function mountShow(invoice: InvoiceDetail, readOnly: boolean) {
  return mountWithStubs(InvoiceShow, {
    props: { invoice, canDelete: false, readOnly },
    stubs: SHOW_STUBS,
  })
}

function labels(wrapper: { findAll: (s: string) => { text: () => string }[] }): string[] {
  return wrapper.findAll('button').map((b) => b.text().trim())
}

describe('invoices/show.vue — lecture seule (#1184)', () => {
  test('une facture impayée : ni envoi par e-mail, ni « Marquer comme payée »', () => {
    const w = mountShow(makeInvoice({ status: 'sent' }), true)

    expect(labels(w)).not.toContain('invoices.actions.sendEmail')
    expect(labels(w)).not.toContain('invoices.actions.markPaid')
    expect(w.find('[data-payment-card]').exists()).toBe(false)
    // Le PDF reste téléchargeable : c'est une lecture.
    expect(w.find('a[href="/invoices/42/pdf"]').exists()).toBe(true)
  })

  test('un devis brouillon : ni « Convertir », ni « Marquer comme envoyée », ni « Modifier »', () => {
    const w = mountShow(makeInvoice({ kind: 'quote', status: 'draft' }), true)

    expect(labels(w)).not.toContain('invoices.actions.convert')
    expect(labels(w)).not.toContain('invoices.actions.markSent')
    expect(labels(w)).not.toContain('invoices.actions.sendEmail')
    expect(w.find('a[href="/invoices/42/edit"]').exists()).toBe(false)
  })

  test('module actif : les mêmes actions restent proposées', () => {
    const invoice = mountShow(makeInvoice({ status: 'sent' }), false)
    expect(labels(invoice)).toContain('invoices.actions.sendEmail')
    expect(labels(invoice)).toContain('invoices.actions.markPaid')

    const quote = mountShow(makeInvoice({ kind: 'quote', status: 'draft' }), false)
    expect(labels(quote)).toContain('invoices.actions.convert')
    expect(labels(quote)).toContain('invoices.actions.markSent')
    expect(quote.find('a[href="/invoices/42/edit"]').exists()).toBe(true)
  })
})

describe('invoices/index.vue — état vide en lecture seule (#1184)', () => {
  const empty: InvoicesPaginated = {
    data: [],
    meta: { total: 0, perPage: 20, currentPage: 1, lastPage: 1 },
  }

  function mountIndex(readOnly: boolean) {
    return mountWithStubs(InvoicesIndex, {
      props: {
        invoices: empty,
        filters: {
          q: '',
          status: '',
          kind: '',
          clientId: null,
          issuedFrom: '',
          issuedTo: '',
          sort: 'issuedAt',
          direction: 'desc',
          page: 1,
          perPage: 20,
        },
        clientOptions: [],
        canDelete: false,
        readOnly,
      },
      stubs: {
        InvoiceListToolbar: { template: '<div />' },
        InvoicesExportDialog: { template: '<div />' },
        BasePagination: { template: '<div />' },
      },
    })
  }

  test('lecture seule : l’état vide ne propose pas de créer une facture', () => {
    const w = mountIndex(true)

    expect(w.find('[data-base-empty-state]').exists()).toBe(true)
    expect(w.find('[data-empty-action]').exists()).toBe(false)
  })

  test('module actif : l’état vide propose de créer une facture', () => {
    const w = mountIndex(false)

    expect(w.find('[data-empty-action]').exists()).toBe(true)
  })
})
