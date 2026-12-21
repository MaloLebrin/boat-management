import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { InvoiceDetail, InvoiceStatus } from '../../shared/types/invoice'

/**
 * Le formulaire ne soumet que les statuts qu'il sait poser (#1182) : un devis
 * déjà envoyé, édité, ne renvoie pas `sent` — le serveur le refuserait, et le
 * statut enregistré est conservé faute de valeur soumise.
 */

const mockPut = vi.hoisted(() => vi.fn())
const mockPost = vi.hoisted(() => vi.fn())

vi.mock('@inertiajs/vue3', () => ({
  Head: { template: '<div><slot /></div>' },
  router: { put: mockPut, post: mockPost },
  usePage: () => ({ props: { appT: {}, locale: 'en', errors: {}, organizationCurrency: 'EUR' } }),
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a :href="href"><slot /></a>', props: ['href'] },
}))
vi.mock('~/components/invoices/InvoiceLinesEditor.vue', () => ({
  default: { template: '<div />', props: ['modelValue', 'taxRate', 'currency'] },
}))
vi.mock('~/components/invoices/InvoiceTotalsPreview.vue', () => ({
  default: { template: '<div />' },
}))

import InvoiceForm from '../../inertia/pages/invoices/form.vue'

function makeInvoice(status: InvoiceStatus, kind: InvoiceDetail['kind'] = 'quote'): InvoiceDetail {
  return {
    id: 42,
    kind,
    number: 'DEV-000001',
    status,
    clientId: null,
    clientName: null,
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
    lines: [{ id: 1, label: 'Location', quantity: 1, unitPrice: 100, amount: 100, position: 0 }],
    sourceQuote: null,
    convertedInvoice: null,
    reservationBoatId: null,
    onlinePaymentUrl: null,
    creditedInvoice: null,
    creditNotes: [],
    creditedTotal: 0,
    balanceDue: 0,
  }
}

function mountForm(invoice: InvoiceDetail | null) {
  return mount(InvoiceForm, { props: { invoice, clientOptions: [] } })
}

function statusSelect(wrapper: ReturnType<typeof mountForm>) {
  return wrapper.find('select[name="status"]')
}

function optionValues(wrapper: ReturnType<typeof mountForm>) {
  return statusSelect(wrapper)
    .findAll('option')
    .map((o) => o.attributes('value'))
    .filter((v) => v)
}

function submittedPayload(): Record<string, unknown> {
  const call = mockPut.mock.calls[0] ?? mockPost.mock.calls[0]
  return call[1] as Record<string, unknown>
}

describe('invoices/form.vue — statut (#1182)', () => {
  beforeEach(() => vi.clearAllMocks())

  test('a new document only offers draft and cancelled', () => {
    expect(optionValues(mountForm(null))).toEqual(['draft', 'cancelled'])
  })

  test('a draft is submitted with its status', async () => {
    const wrapper = mountForm(makeInvoice('draft', 'invoice'))
    await wrapper.find('form').trigger('submit')
    expect(mockPut).toHaveBeenCalledOnce()
    expect(submittedPayload().status).toBe('draft')
  })

  test('a sent quote shows its status, but does not submit it', async () => {
    const wrapper = mountForm(makeInvoice('sent'))
    expect(optionValues(wrapper)).toEqual(['sent', 'draft', 'cancelled'])

    await wrapper.find('form').trigger('submit')
    expect(submittedPayload().status).toBeUndefined()
  })

  test('a sent quote moved back to draft submits draft', async () => {
    const wrapper = mountForm(makeInvoice('sent'))
    await statusSelect(wrapper).setValue('draft')
    await wrapper.find('form').trigger('submit')
    expect(submittedPayload().status).toBe('draft')
  })
})
