import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import type { InvoiceDetail, InvoiceKind, InvoiceStatus } from '../../shared/types/invoice'

/**
 * Lien de paiement en ligne en lecture seule (#1210) : module CRM & Facturation
 * résilié, `POST /invoices/:id/payment-link` est derrière `requireModulePlan`.
 * On ne propose plus de créer un lien ; un lien déjà créé reste visible et
 * copiable, car le client peut toujours payer.
 *
 * Chaque cas « absent en lecture seule » a son pendant « présent avec le module
 * actif », sans quoi le test négatif ne prouverait rien.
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

import { resetInertiaMock, routerSpies } from './helpers/inertia_mock'
import InvoiceOnlinePaymentCard from '../../inertia/components/invoices/InvoiceOnlinePaymentCard.vue'
import InvoiceShow from '../../inertia/pages/invoices/show.vue'

const LINK = 'https://app.test/pay/tok_1'
const CARD = '[data-testid="invoice-online-payment"]'
// Le stub de `BaseInput` pose l'attribut sur son conteneur, le vrai sur l'input.
const URL_FIELD = '[data-testid="invoice-online-payment-url"]'
const URL_INPUT = `input${URL_FIELD}, ${URL_FIELD} input`
const COPY = '[data-testid="base-copy-field-button"]'
const CREATE = 'invoices.onlinePayment.createLink'

beforeEach(() => {
  resetInertiaMock()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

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

interface CardProps {
  invoice: InvoiceDetail
  canAcceptOnlinePayments: boolean
  readOnly?: boolean
}

function mountCard(props: CardProps) {
  return mountWithStubs(InvoiceOnlinePaymentCard, { props })
}

type CardWrapper = ReturnType<typeof mountCard>

function hasCreateButton(w: CardWrapper): boolean {
  return w.findAll('button').some((b) => b.text().trim() === CREATE)
}

// Factures réglables en ligne : la seule zone où la carte s'affiche.
const PAYABLE: InvoiceStatus[] = ['sent', 'overdue']
const BOTH = [true, false]

describe('InvoiceOnlinePaymentCard — lecture seule (#1210)', () => {
  test.each(PAYABLE.flatMap((status) => BOTH.map((canAccept) => ({ status, canAccept }))))(
    'lien existant ($status, encaissement en ligne : $canAccept) : visible, copiable, pas de création',
    async ({ status, canAccept }) => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      vi.stubGlobal('navigator', { clipboard: { writeText } })
      const w = mountCard({
        invoice: makeInvoice({ status, onlinePaymentUrl: LINK }),
        canAcceptOnlinePayments: canAccept,
        readOnly: true,
      })

      expect(w.find(CARD).exists()).toBe(true)
      expect((w.find(URL_INPUT).element as HTMLInputElement).value).toBe(LINK)
      expect(hasCreateButton(w)).toBe(false)
      expect(w.text()).not.toContain('invoices.onlinePayment.noLinkHint')

      await w.find(COPY).trigger('click')
      expect(writeText).toHaveBeenCalledWith(LINK)
      expect(routerSpies.post).not.toHaveBeenCalled()
    }
  )

  test.each(PAYABLE.flatMap((status) => BOTH.map((canAccept) => ({ status, canAccept }))))(
    'sans lien ($status, encaissement en ligne : $canAccept) : la carte disparaît',
    ({ status, canAccept }) => {
      const w = mountCard({
        invoice: makeInvoice({ status }),
        canAcceptOnlinePayments: canAccept,
        readOnly: true,
      })

      expect(w.find(CARD).exists()).toBe(false)
      expect(w.findAll('button')).toHaveLength(0)
      expect(w.text()).not.toContain('invoices.onlinePayment.noLinkHint')
    }
  )

  const NOT_PAYABLE: { kind: InvoiceKind; status: InvoiceStatus; paidAt?: string }[] = [
    { kind: 'invoice', status: 'draft' },
    { kind: 'invoice', status: 'paid', paidAt: '2026-08-01' },
    { kind: 'invoice', status: 'cancelled' },
    { kind: 'invoice', status: 'credited' },
    { kind: 'quote', status: 'sent' },
    { kind: 'credit_note', status: 'sent' },
  ]

  test.each(NOT_PAYABLE)(
    '$kind / $status non réglable en ligne : rien, même avec un lien',
    ({ kind, status, paidAt }) => {
      const w = mountCard({
        invoice: makeInvoice({ kind, status, paidAt: paidAt ?? null, onlinePaymentUrl: LINK }),
        canAcceptOnlinePayments: true,
        readOnly: true,
      })

      expect(w.find(CARD).exists()).toBe(false)
    }
  )

  test('passage en lecture seule à chaud : le bouton de création disparaît', async () => {
    const w = mountCard({ invoice: makeInvoice(), canAcceptOnlinePayments: true, readOnly: false })
    expect(hasCreateButton(w)).toBe(true)

    await w.setProps({ readOnly: true })

    expect(w.find(CARD).exists()).toBe(false)
    expect(hasCreateButton(w)).toBe(false)
  })
})

describe('InvoiceOnlinePaymentCard — module actif (pendant)', () => {
  test.each([{ readOnly: false }, { readOnly: undefined }])(
    'sans lien, readOnly=$readOnly : « Créer le lien » poste vers /invoices/42/payment-link',
    async ({ readOnly }) => {
      const w = mountCard({ invoice: makeInvoice(), canAcceptOnlinePayments: true, readOnly })

      expect(w.find(CARD).exists()).toBe(true)
      expect(w.text()).toContain('invoices.onlinePayment.noLinkHint')
      const button = w.findAll('button').find((b) => b.text().trim() === CREATE)
      expect(button).toBeDefined()
      await button!.trigger('click')

      expect(routerSpies.post).toHaveBeenCalledTimes(1)
      expect(routerSpies.post).toHaveBeenCalledWith(
        '/invoices/42/payment-link',
        {},
        expect.objectContaining({ preserveScroll: true })
      )
    }
  )

  test('sans lien ni encaissement en ligne : rien à proposer (inchangé)', () => {
    const w = mountCard({ invoice: makeInvoice(), canAcceptOnlinePayments: false, readOnly: false })

    expect(w.find(CARD).exists()).toBe(false)
  })

  test('lien existant : visible, sans bouton de création (inchangé)', () => {
    const w = mountCard({
      invoice: makeInvoice({ onlinePaymentUrl: LINK }),
      canAcceptOnlinePayments: true,
      readOnly: false,
    })

    expect((w.find(URL_INPUT).element as HTMLInputElement).value).toBe(LINK)
    expect(hasCreateButton(w)).toBe(false)
  })
})

describe('invoices/show.vue — transmet readOnly à la carte (#1210)', () => {
  // Tout est bouchonné sauf la carte de paiement en ligne, rendue pour de vrai.
  const STUBS = {
    InvoiceStatusBadge: { template: '<span />' },
    InvoiceDetailsCard: { template: '<div />' },
    InvoiceLinesCard: { template: '<div />' },
    InvoicePaymentCard: { template: '<div />' },
    InvoiceCreditNotesCard: { template: '<div />' },
    InvoiceRemindersCard: { template: '<div />' },
  }

  function mountShow(invoice: InvoiceDetail, readOnly?: boolean) {
    return mountWithStubs(InvoiceShow, {
      props: { invoice, canDelete: false, canAcceptOnlinePayments: true, readOnly },
      stubs: STUBS,
    })
  }

  test('lecture seule, sans lien : pas de « Créer le lien de paiement » sur la fiche', () => {
    const w = mountShow(makeInvoice(), true)

    expect(w.find(CARD).exists()).toBe(false)
    expect(w.text()).not.toContain(CREATE)
  })

  test('lecture seule, lien existant : le lien reste affiché sur la fiche', () => {
    const w = mountShow(makeInvoice({ onlinePaymentUrl: LINK }), true)

    expect((w.find(URL_INPUT).element as HTMLInputElement).value).toBe(LINK)
    expect(w.text()).not.toContain(CREATE)
  })

  test.each([{ readOnly: false }, { readOnly: undefined }])(
    'module actif (readOnly=$readOnly) : la fiche propose de créer le lien',
    ({ readOnly }) => {
      const w = mountShow(makeInvoice(), readOnly)

      expect(w.find(CARD).exists()).toBe(true)
      expect(w.text()).toContain(CREATE)
    }
  )
})
