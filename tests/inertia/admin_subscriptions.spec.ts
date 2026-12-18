import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Écran Abonnements du back-office plateforme (#1155) : indicateurs et MRR
 * estimé, santé du webhook Stripe, listes de vigilance, liste filtrable.
 */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/subscriptions', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: { get: vi.fn() },
}))

vi.mock('~/composables/use_list_filters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/composables/use_list_filters')>()
  return {
    ...actual,
    visitList: (url: string, query: Record<string, unknown>) => {
      visits.calls.push([url, query])
    },
  }
})

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
  }),
}))

vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({
    formatNumber: (v: number, options?: Intl.NumberFormatOptions) =>
      options?.style === 'percent' ? `${Math.round(v * 100)}%` : String(v),
    formatCurrency: (v: number, options?: { currency?: string }) =>
      `${v.toFixed(2)} ${options?.currency ?? '?'}`,
  }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({
    formatDate: (v: string) => `date:${v.slice(0, 10)}`,
    formatDateTime: (v: string) => `datetime:${v.slice(0, 16)}`,
  }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template:
      '<a data-inertia-link :data-route="route" :data-params="JSON.stringify(params ?? {})"><slot /></a>',
    props: ['href', 'route', 'params', 'ariaCurrent'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import SubscriptionsIndex from '../../inertia/pages/admin/subscriptions/index.vue'
import type {
  AdminSubscriptionRow,
  AdminSubscriptionsIndexProps,
  AdminSubscriptionsOverview,
} from '../../shared/types/admin'

function row(over: Partial<AdminSubscriptionRow> = {}): AdminSubscriptionRow {
  return {
    id: 1,
    organizationId: 11,
    organizationName: 'Voiles du Port',
    planTier: 'pro',
    billingInterval: 'month',
    status: 'active',
    discount: null,
    hasPaymentMethod: true,
    freePeriodEndsAt: null,
    freePeriodReminded: false,
    currentPeriodEnd: '2027-01-10T00:00:00.000Z',
    cancelAtPeriodEnd: false,
    createdAt: '2026-06-01T00:00:00.000Z',
    offCatalog: false,
    stripeSubscriptionUrl: 'https://dashboard.stripe.com/test/subscriptions/sub_1',
    stripeCustomerUrl: 'https://dashboard.stripe.com/test/customers/cus_1',
    ...over,
  }
}

const freeRow = row({
  id: 2,
  organizationId: 12,
  organizationName: 'Flotte Offerte',
  discount: {
    name: 'Lancement',
    percentOff: 100,
    amountOffCents: null,
    currency: null,
    end: '2026-12-24T00:00:00.000Z',
  },
  hasPaymentMethod: false,
  freePeriodEndsAt: '2026-12-24T00:00:00.000Z',
  freePeriodReminded: true,
  stripeCustomerUrl: null,
})

function overview(over: Partial<AdminSubscriptionsOverview> = {}): AdminSubscriptionsOverview {
  return {
    byStatus: {
      active: 3,
      trialing: 1,
      past_due: 0,
      canceled: 2,
      incomplete: 0,
      incomplete_expired: 0,
      unpaid: 0,
      paused: 0,
    },
    byPlan: { pro: 3, enterprise: 1 },
    byInterval: { month: 3, year: 1 },
    mrr: { estimatedCents: 10_850, countedSubscriptions: 3, offCatalogCount: 0 },
    cancelScheduled: { count: 0, estimatedCents: 0 },
    ...over,
  }
}

function props(over: Partial<AdminSubscriptionsIndexProps> = {}): AdminSubscriptionsIndexProps {
  return {
    overview: overview(),
    watchlists: { freePeriodsEnding: [freeRow], pastDue: [], incomplete: [] },
    webhook: {
      lastEventAt: '2026-12-19T08:00:00.000Z',
      stale: false,
      eventsByType: [{ type: 'invoice.paid', count: 4 }],
    },
    subscriptions: {
      data: [row(), freeRow],
      meta: { total: 2, perPage: 25, currentPage: 1, lastPage: 1 },
    },
    filters: { q: '', status: '', plan: '', interval: '', flag: '', page: 1 },
    freePeriodWatchDays: 14,
    webhookStaleHours: 48,
    webhookWindowDays: 7,
    ...over,
  }
}

beforeEach(() => {
  visits.calls = []
})

describe('admin/subscriptions/index', () => {
  test('affiche le MRR estimé en euros et les statuts clés', () => {
    const wrapper = mount(SubscriptionsIndex, { props: props() })
    expect(wrapper.get('[data-testid="admin-subscriptions-stat-mrr"]').text()).toContain(
      '108.50 EUR'
    )
    expect(wrapper.get('[data-testid="admin-subscriptions-stat-active"]').text()).toContain('3')
    expect(wrapper.find('[data-testid="admin-subscriptions-off-catalog"]').exists()).toBe(false)
    const breakdown = wrapper.get('[data-testid="admin-subscriptions-breakdown"]').text()
    expect(breakdown).toContain('settings.billing.subscription.status.canceled')
    expect(breakdown).not.toContain('settings.billing.subscription.status.paused')
  })

  test('signale les prix hors barème, les impayés et le MRR des résiliations', () => {
    const wrapper = mount(SubscriptionsIndex, {
      props: props({
        overview: overview({
          byStatus: { ...overview().byStatus, past_due: 2 },
          mrr: { estimatedCents: 5000, countedSubscriptions: 2, offCatalogCount: 1 },
          cancelScheduled: { count: 1, estimatedCents: 2000 },
        }),
      }),
    })
    expect(wrapper.get('[data-testid="admin-subscriptions-off-catalog"]').text()).toContain(
      'admin.subscriptions.overview.offCatalog'
    )
    expect(wrapper.get('[data-testid="admin-subscriptions-stat-pastDue"]').text()).toContain(
      'common.tone.warning'
    )
    expect(
      wrapper.get('[data-testid="admin-subscriptions-stat-cancelScheduled"]').text()
    ).toContain('admin.subscriptions.overview.cancelScheduledMrr(20.00 EUR)')
  })

  test('webhook à jour : information, événements par type', () => {
    const webhook = mount(SubscriptionsIndex, { props: props() }).get(
      '[data-testid="admin-stripe-webhook"]'
    )
    expect(webhook.attributes('data-stale')).toBe('false')
    expect(webhook.text()).toContain(
      'admin.subscriptions.webhook.lastEvent(datetime:2026-12-19T08:00)'
    )
    expect(webhook.get('[data-testid="admin-stripe-webhook-types"]').text()).toContain(
      'invoice.paid'
    )
  })

  test('webhook muet ou jamais reçu : avertissement', () => {
    const webhook = mount(SubscriptionsIndex, {
      props: props({ webhook: { lastEventAt: null, stale: true, eventsByType: [] } }),
    }).get('[data-testid="admin-stripe-webhook"]')
    expect(webhook.attributes('data-stale')).toBe('true')
    expect(webhook.text()).toContain('admin.subscriptions.webhook.staleTitle(48)')
    expect(webhook.text()).toContain('admin.subscriptions.webhook.never')
    expect(webhook.find('[data-testid="admin-stripe-webhook-types"]').exists()).toBe(false)
  })

  test('listes de vigilance : période offerte avec moyen de paiement et rappel, listes vides', () => {
    const wrapper = mount(SubscriptionsIndex, { props: props() })
    const free = wrapper.get('[data-testid="admin-watchlist-freePeriodsEnding"]')
    expect(free.text()).toContain('admin.subscriptions.watchlists.freePeriods.title(14)')
    expect(free.text()).toContain('Flotte Offerte')
    expect(free.text()).toContain('date:2026-12-24')
    expect(free.get('[data-testid="admin-watchlist-payment-method"]').text()).toBe(
      'admin.subscriptions.paymentMethod.missing'
    )
    expect(free.get('[data-testid="admin-watchlist-reminder"]').text()).toBe(
      'admin.subscriptions.watchlists.freePeriods.reminded'
    )
    expect(wrapper.get('[data-testid="admin-watchlist-pastDue"]').text()).toContain(
      'admin.subscriptions.watchlists.pastDue.empty'
    )
  })

  test('tableau : organisation liée, badges, remise, liens Stripe en nouvel onglet', () => {
    const rows = mount(SubscriptionsIndex, { props: props() }).findAll(
      '[data-testid="admin-subscriptions-table"] tbody tr'
    )
    expect(rows).toHaveLength(2)
    const link = rows[0].get('a[data-inertia-link]')
    expect(link.attributes('data-route')).toBe('admin.organizations.show')
    expect(JSON.parse(link.attributes('data-params') ?? '{}')).toEqual({ id: 11 })
    expect(rows[0].get('[data-testid="admin-subscription-status-active"]').exists()).toBe(true)

    const stripe = rows[0].get('[data-testid="admin-stripe-subscription-link"]')
    expect(stripe.attributes('href')).toBe('https://dashboard.stripe.com/test/subscriptions/sub_1')
    expect(stripe.attributes('target')).toBe('_blank')
    expect(stripe.attributes('rel')).toBe('noopener')
    expect(rows[0].find('[data-testid="admin-stripe-customer-link"]').exists()).toBe(true)

    expect(rows[1].text()).toContain('Lancement · 100%')
    expect(rows[1].find('[data-testid="admin-subscription-free-period"]').exists()).toBe(true)
    expect(rows[1].find('[data-testid="admin-stripe-customer-link"]').exists()).toBe(false)
  })

  test('badges hors barème et résiliation programmée, remise en montant', () => {
    const rows = mount(SubscriptionsIndex, {
      props: props({
        subscriptions: {
          data: [
            row({
              offCatalog: true,
              cancelAtPeriodEnd: true,
              discount: {
                name: null,
                percentOff: null,
                amountOffCents: 500,
                currency: 'eur',
                end: null,
              },
            }),
          ],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    }).findAll('[data-testid="admin-subscriptions-table"] tbody tr')
    expect(rows[0].find('[data-testid="admin-subscription-off-catalog"]').exists()).toBe(true)
    expect(rows[0].find('[data-testid="admin-subscription-cancel-scheduled"]').exists()).toBe(true)
    expect(rows[0].text()).toContain('admin.subscriptions.discountUnnamed · 5.00 EUR')
  })

  test('liste vide : état vide, pas de tableau', () => {
    const wrapper = mount(SubscriptionsIndex, {
      props: props({
        subscriptions: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(wrapper.text()).toContain('admin.subscriptions.list.empty')
    expect(wrapper.find('[data-testid="admin-subscriptions-table"]').exists()).toBe(false)
  })

  test('la pagination garde les filtres', async () => {
    const wrapper = mount(SubscriptionsIndex, {
      props: props({
        filters: { q: '', status: 'active', plan: 'pro', interval: '', flag: '', page: 1 },
        subscriptions: {
          data: [row()],
          meta: { total: 60, perPage: 25, currentPage: 1, lastPage: 3 },
        },
      }),
    })
    wrapper.findComponent({ name: 'BasePagination' }).vm.$emit('update:page', 2)
    await wrapper.vm.$nextTick()
    expect(visits.calls).toContainEqual([
      '/admin/subscriptions',
      { q: '', status: 'active', plan: 'pro', interval: '', flag: '', page: 2 },
    ])
  })

  test('un filtre de situation repart de la page 1', async () => {
    const wrapper = mount(SubscriptionsIndex, {
      props: props({ filters: { q: '', status: '', plan: '', interval: '', flag: '', page: 3 } }),
    })
    const selects = wrapper.findAllComponents({ name: 'BaseSelect' })
    selects[3].vm.$emit('update:modelValue', 'free_period')
    await wrapper.vm.$nextTick()
    expect(visits.calls.at(-1)).toEqual([
      '/admin/subscriptions',
      { q: '', status: '', plan: '', interval: '', flag: 'free_period', page: 1 },
    ])
  })
})
