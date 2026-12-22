import { beforeEach, describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import type {
  InvoiceDetail,
  InvoiceKind,
  InvoiceRow,
  InvoicesPaginated,
  InvoiceStatus,
} from '../../shared/types/invoice'
import type { InvoiceRemindersInfo } from '../../shared/types/invoice_reminder'

/**
 * Module CRM & Facturation résilié (#1184) : les factures restent consultables
 * (`readOnly: true`), mais aucune action d'écriture ne doit s'afficher — les
 * routes visées sont derrière `requireModulePlan` et renverraient vers
 * `/settings/billing` sans explication.
 *
 * Chaque assertion « absent en lecture seule » a son pendant « présent avec le
 * module actif » : sans lui, un test négatif passe aussi quand la condition
 * d'affichage change pour une autre raison, et ne prouve plus rien.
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
import InvoiceShow from '../../inertia/pages/invoices/show.vue'
import InvoicesIndex from '../../inertia/pages/invoices/index.vue'

beforeEach(() => {
  resetInertiaMock()
})

const KINDS: InvoiceKind[] = ['quote', 'invoice', 'credit_note']
const STATUSES: InvoiceStatus[] = ['draft', 'sent', 'paid', 'overdue', 'cancelled', 'credited']
const MATRIX = KINDS.flatMap((kind) => STATUSES.map((status) => ({ kind, status })))

const REMINDERS: InvoiceRemindersInfo = {
  count: 0,
  lastReminderAt: null,
  disabled: false,
  history: [],
  automaticEnabled: true,
}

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

// Les sous-cartes qui portent leurs propres écritures (avoirs, relances)
// exposent la valeur `readOnly` reçue : la page doit la leur transmettre.
const SHOW_STUBS = {
  InvoiceStatusBadge: { template: '<span />' },
  InvoiceDetailsCard: { template: '<div />' },
  InvoiceLinesCard: { template: '<div />' },
  InvoicePaymentCard: { template: '<div data-payment-card />' },
  InvoiceCreditNotesCard: {
    props: ['invoice', 'readOnly'],
    template: '<div data-credit-notes-card :data-read-only="String(readOnly)" />',
  },
  InvoiceRemindersCard: {
    props: ['invoice', 'reminders', 'readOnly'],
    template: '<div data-reminders-card :data-read-only="String(readOnly)" />',
  },
  InvoiceOnlinePaymentCard: { template: '<div />' },
}

interface ShowOptions {
  readOnly: boolean
  canDelete?: boolean
}

function mountShow(invoice: InvoiceDetail, { readOnly, canDelete = true }: ShowOptions) {
  return mountWithStubs(InvoiceShow, {
    props: { invoice, canDelete, readOnly, reminders: REMINDERS },
    stubs: SHOW_STUBS,
  })
}

type Wrapper = ReturnType<typeof mountShow>

function labels(wrapper: Wrapper): string[] {
  return wrapper.findAll('button').map((b) => b.text().trim())
}

function clickLabel(wrapper: Wrapper, label: string) {
  const button = wrapper.findAll('button').find((b) => b.text().trim() === label)
  if (!button) throw new Error(`bouton « ${label} » introuvable : ${labels(wrapper).join(', ')}`)
  return button.trigger('click')
}

describe('invoices/show.vue — lecture seule (#1184)', () => {
  test.each(MATRIX)('$kind / $status : seul le PDF reste proposé', ({ kind, status }) => {
    const w = mountShow(makeInvoice({ kind, status }), { readOnly: true })

    // Liste exacte : une action ajoutée plus tard sans garde fera échouer ce test.
    expect(labels(w)).toEqual(['invoices.actions.downloadPdf'])
    expect(w.find('a[href="/invoices/42/pdf"]').exists()).toBe(true)
    expect(w.find('a[href="/invoices/42/edit"]').exists()).toBe(false)
    expect(w.find('[data-payment-card]').exists()).toBe(false)
  })

  test('« Supprimer » reste masqué même si le serveur envoie canDelete=true', () => {
    const w = mountShow(makeInvoice({ status: 'draft' }), { readOnly: true, canDelete: true })

    expect(labels(w)).not.toContain('invoices.delete')
  })

  test('les cartes Avoirs et Relances reçoivent readOnly=true', () => {
    const w = mountShow(makeInvoice({ status: 'sent' }), { readOnly: true })

    expect(w.find('[data-credit-notes-card]').attributes('data-read-only')).toBe('true')
    expect(w.find('[data-reminders-card]').attributes('data-read-only')).toBe('true')
  })

  test('l’avis « facture figée » reste affiché : il ne dépend pas du module', () => {
    const w = mountShow(makeInvoice({ status: 'sent' }), { readOnly: true })

    expect(w.text()).toContain('invoices.lockedNotice')
  })
})

describe('invoices/show.vue — module actif (pendant de la lecture seule)', () => {
  test('facture émise impayée : e-mail, paiement, bloc paiement et suppression proposés', () => {
    const w = mountShow(makeInvoice({ status: 'sent' }), { readOnly: false })

    expect(labels(w)).toEqual(
      expect.arrayContaining([
        'invoices.actions.downloadPdf',
        'invoices.actions.sendEmail',
        'invoices.actions.markPaid',
        'invoices.delete',
      ])
    )
    expect(w.find('[data-payment-card]').exists()).toBe(true)
    expect(w.find('[data-credit-notes-card]').attributes('data-read-only')).toBe('false')
    expect(w.find('[data-reminders-card]').attributes('data-read-only')).toBe('false')
  })

  test('devis brouillon : conversion, émission, e-mail et modification proposés', () => {
    const w = mountShow(makeInvoice({ kind: 'quote', status: 'draft' }), { readOnly: false })

    expect(labels(w)).toEqual(
      expect.arrayContaining([
        'invoices.actions.sendEmail',
        'invoices.actions.markSent',
        'invoices.actions.convert',
        'invoices.delete',
      ])
    )
    expect(w.find('a[href="/invoices/42/edit"]').exists()).toBe(true)
  })

  test.each([
    { label: 'invoices.actions.sendEmail', url: '/invoices/42/send', kind: 'invoice' as const },
    { label: 'invoices.actions.markPaid', url: '/invoices/42/pay', kind: 'invoice' as const },
    { label: 'invoices.actions.markSent', url: '/invoices/42/mark-sent', kind: 'quote' as const },
    { label: 'invoices.actions.convert', url: '/invoices/42/convert', kind: 'quote' as const },
  ])('$label poste vers $url', async ({ label, url, kind }) => {
    const status = kind === 'quote' ? 'draft' : 'sent'
    const w = mountShow(makeInvoice({ kind, status }), { readOnly: false })

    await clickLabel(w, label)

    expect(routerSpies.post).toHaveBeenCalledTimes(1)
    expect(routerSpies.post).toHaveBeenCalledWith(
      url,
      {},
      expect.objectContaining({ preserveScroll: true })
    )
  })

  test('readOnly absent (prop facultative) : la fiche est modifiable', () => {
    const w = mountWithStubs(InvoiceShow, {
      props: { invoice: makeInvoice({ status: 'sent' }), canDelete: true },
      stubs: SHOW_STUBS,
    })

    expect(labels(w)).toContain('invoices.actions.markPaid')
    expect(w.find('[data-payment-card]').exists()).toBe(true)
  })
})

describe('invoices/index.vue — lecture seule (#1184)', () => {
  const FILTERS = {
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
  }

  function makeRow(overrides: Partial<InvoiceRow> = {}): InvoiceRow {
    return {
      id: 7,
      kind: 'invoice',
      number: 'FAC-000007',
      status: 'draft',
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
      reminderCount: 0,
      ...overrides,
    }
  }

  function mountIndex(readOnly: boolean, data: InvoiceRow[] = []) {
    const invoices: InvoicesPaginated = {
      data,
      meta: { total: data.length, perPage: 20, currentPage: 1, lastPage: 1 },
    }
    return mountWithStubs(InvoicesIndex, {
      props: { invoices, filters: FILTERS, clientOptions: [], canDelete: false, readOnly },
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
    expect(w.find('a[href="/invoices/new"]').exists()).toBe(false)
    expect(w.text()).toContain('invoices.readOnlyNotice')
  })

  test('module actif : l’état vide mène à /invoices/new', async () => {
    const w = mountIndex(false)

    expect(w.text()).not.toContain('invoices.readOnlyNotice')
    await w.find('[data-empty-action]').trigger('click')
    expect(routerSpies.visit).toHaveBeenCalledWith('/invoices/new')
  })

  test('lecture seule avec des factures : consultation seule, ni création ni modification', () => {
    const w = mountIndex(true, [makeRow()])

    expect(w.find('a[href="/invoices/7"]').exists()).toBe(true)
    expect(w.find('a[href="/invoices/7/edit"]').exists()).toBe(false)
    expect(w.find('a[href="/invoices/new"]').exists()).toBe(false)
  })

  test('module actif avec des factures : création et modification proposées', () => {
    const w = mountIndex(false, [makeRow()])

    expect(w.find('a[href="/invoices/7/edit"]').exists()).toBe(true)
    expect(w.find('a[href="/invoices/new"]').exists()).toBe(true)
  })
})
