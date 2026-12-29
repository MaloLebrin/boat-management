import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/** Écran Leads du simulateur du back-office plateforme (#1335). */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/simulator-leads', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: { get: vi.fn() },
}))

vi.mock('~/composables/use_list_filters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/use_list_filters')>()),
  visitList: (url: string, query: Record<string, unknown>) => {
    visits.calls.push([url, query])
  },
}))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
  }),
}))

vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({
    formatNumber: (v: number, options?: Intl.NumberFormatOptions) =>
      options?.style === 'percent' ? `${v * 100} %` : String(v),
    formatCurrencyNoDecimals: (v: number) => `${v} €`,
    formatLength: (v: number) => `${v} m`,
  }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDate: (v: string) => `date:${v.slice(0, 10)}` }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template:
      '<a data-inertia-link :data-route="route" :data-params="JSON.stringify(params ?? {})"><slot /></a>',
    props: ['href', 'route', 'params'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import LeadsIndex from '../../inertia/pages/admin/simulator_leads/index.vue'
import type {
  AdminSimulatorLeadFilters,
  AdminSimulatorLeadRow,
  AdminSimulatorLeadsIndexProps,
} from '../../shared/types/admin'

const filters: AdminSimulatorLeadFilters = {
  q: '',
  period: '',
  boatType: '',
  locale: '',
  conversion: '',
  consent: '',
  page: 1,
}

const row: AdminSimulatorLeadRow = {
  id: 'lead-1',
  email: 'skipper@example.test',
  boatType: 'sailboat',
  lengthM: 9.5,
  totalMin: 1000,
  totalMax: 2000,
  locale: 'fr',
  firstContactAt: '2026-12-01T09:00:00.000Z',
  lastContactAt: '2026-12-10T09:00:00.000Z',
  consent: 'confirmed',
  reminders: { d3: 'sent', d7: 'scheduled' },
  conversion: 'converted',
  userId: 12,
}

function mountPage(over: Partial<AdminSimulatorLeadsIndexProps> = {}) {
  return mount(LeadsIndex, {
    props: {
      overview: {
        total: 20,
        newRecently: 6,
        converted: 4,
        existingCustomers: 4,
        conversionRate: 0.25,
        consented: 7,
        shares: { createdRecently: 3, active: 9 },
      },
      leads: { data: [row], meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 } },
      filters,
      recentDays: 30,
      ...over,
    },
  })
}

beforeEach(() => {
  visits.calls = []
})

describe('admin/simulator_leads/index', () => {
  test('affiche les indicateurs et les limites du rapprochement', () => {
    const wrapper = mountPage()
    const stat = (key: string) =>
      wrapper.get(`[data-testid="admin-simulator-leads-stat-${key}"]`).text()

    expect(stat('total')).toContain('20')
    expect(stat('total')).toContain('overview.newRecently(6,30)')
    expect(stat('converted')).toContain('4')
    expect(stat('conversionRate')).toContain('25 %')
    expect(stat('conversionRate')).toContain('overview.conversionRateHint(4,4)')
    expect(stat('consented')).toContain('7')
    expect(stat('shares')).toContain('3')
    expect(stat('shares')).toContain('overview.sharesActive(9,9)')
    expect(wrapper.text()).toContain('admin.simulatorLeads.overview.limits')
    expect(wrapper.text()).toContain('admin.simulatorLeads.intro')
  })

  test('une ligne : bateau, estimation, badges et lien vers le compte', () => {
    const wrapper = mountPage()
    const line = wrapper.get('[data-testid="admin-simulator-lead-row-lead-1"]')
    expect(line.text()).toContain('skipper@example.test')
    expect(line.text()).toContain('boats.options.propulsion.sailboat')
    expect(line.text()).toContain('9.5 m')
    expect(line.text()).toContain('1000 € – 2000 €')
    expect(line.text()).toContain('date:2026-12-01')
    expect(line.text()).toContain('date:2026-12-10')
    expect(line.get('[data-testid="admin-simulator-lead-consent"]').text()).toBe(
      'admin.simulatorLeads.consents.confirmed'
    )
    const reminders = line.findAll('[data-testid="admin-simulator-lead-reminders"] li')
    expect(reminders[0].text()).toContain('admin.simulatorLeads.reminders.sent')
    expect(reminders[1].text()).toContain('admin.simulatorLeads.reminders.scheduled')
    expect(line.get('[data-testid="admin-simulator-lead-conversion"]').text()).toContain(
      'admin.simulatorLeads.conversions.converted'
    )
    const link = line.get('a')
    expect(link.attributes('data-route')).toBe('admin.users.show')
    expect(JSON.parse(link.attributes('data-params') ?? '{}')).toEqual({ id: 12 })
  })

  test('sans compte, pas de lien', () => {
    const wrapper = mountPage({
      leads: {
        data: [{ ...row, conversion: 'notConverted', userId: null }],
        meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
      },
    })
    expect(wrapper.find('[data-testid="admin-simulator-lead-row-lead-1"] a').exists()).toBe(false)
  })

  test('liste vide : ni tableau ni export', () => {
    const wrapper = mountPage({
      leads: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
    })
    expect(wrapper.text()).toContain('admin.simulatorLeads.empty')
    expect(wrapper.find('[data-testid="admin-simulator-leads-table"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-simulator-leads-export"]').exists()).toBe(false)
  })

  test("l'export reprend les filtres sans la page, hors routage Inertia", () => {
    const plain = mountPage().get('[data-testid="admin-simulator-leads-export"]')
    expect(plain.element.tagName).toBe('A')
    expect(plain.attributes('data-inertia-link')).toBeUndefined()
    expect(plain.attributes('href')).toBe('/admin/simulator-leads/export')

    const filtered = mountPage({
      filters: { ...filters, q: 'a+b@x.fr', consent: 'confirmed', page: 3 },
    }).get('[data-testid="admin-simulator-leads-export"]')
    expect(filtered.attributes('href')).toBe(
      '/admin/simulator-leads/export?q=a%2Bb%40x.fr&consent=confirmed'
    )
  })

  test('chaque filtre revient en page 1 et garde les autres', async () => {
    const current = { ...filters, locale: 'fr' as const, page: 3 }
    const wrapper = mountPage({ filters: current })
    for (const [key, value] of [
      ['period', 'recent'],
      ['boatType', 'rib'],
      ['conversion', 'existingCustomer'],
      ['consent', 'withdrawn'],
    ]) {
      await wrapper.get(`#admin-simulator-leads-${key}`).setValue(value)
      expect(visits.calls.at(-1)).toEqual([
        '/admin/simulator-leads',
        { ...current, [key]: value, page: 1 },
      ])
    }
  })
})
