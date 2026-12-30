import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Écran Consommation IA du back-office plateforme (#1126) : classement des
 * organisations, usage des chats publics et évolution sur six mois.
 */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/ai-usage', isPlatformAdmin: true } }),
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
  }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({
    formatDate: (v: string) => `date:${v}`,
    formatMonthYear: (v: string) => `month:${v.slice(0, 7)}`,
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

import AiUsageIndex from '../../inertia/pages/admin/ai_usage/index.vue'
import type { AdminAiUsageIndexProps, AdminAiUsageOrganizationRow } from '../../shared/types/admin'

const pro: AdminAiUsageOrganizationRow = {
  id: 7,
  name: 'Voiles Pro',
  plan: 'pro',
  tokensUsed: 850_000,
  byokTokensUsed: 0,
  quota: 1_000_000,
  quotaShare: 0.85,
  byokProvider: null,
  quotaOverrideExpiresAt: null,
}

const enterprise: AdminAiUsageOrganizationRow = {
  id: 9,
  name: 'Flotte Entreprise',
  plan: 'enterprise',
  tokensUsed: 2_000_000,
  byokTokensUsed: 0,
  quota: null,
  quotaShare: null,
  byokProvider: 'anthropic',
  quotaOverrideExpiresAt: null,
}

const zero = { conversations: 0, tokensUsed: 0 }

function props(over: Partial<AdminAiUsageIndexProps> = {}): AdminAiUsageIndexProps {
  return {
    filters: { month: '2026-12', page: 1 },
    months: ['2026-12', '2026-11', '2026-10'],
    organizationTokens: 2_850_000,
    organizationByokTokens: 0,
    organizations: {
      data: [enterprise, pro],
      meta: { total: 2, perPage: 25, currentPage: 1, lastPage: 1 },
    },
    features: [
      { feature: 'boat_suggestions', tokensUsed: 750, byokTokensUsed: 0 },
      { feature: 'assistant', tokensUsed: 0, byokTokensUsed: 40 },
      { feature: 'unattributed', tokensUsed: 250, byokTokensUsed: 0 },
    ],
    public: {
      totals: { diagnosis: { conversations: 5, tokensUsed: 40_000 }, part_search: zero },
      days: [
        {
          day: '2026-12-02',
          bySurface: { diagnosis: { conversations: 5, tokensUsed: 40_000 }, part_search: zero },
        },
      ],
    },
    history: [
      { month: '2026-11', organizationTokens: 0, publicTokens: 0 },
      { month: '2026-12', organizationTokens: 300, publicTokens: 100 },
    ],
    ...over,
  }
}

beforeEach(() => {
  visits.calls = []
})

describe('admin/ai_usage/index', () => {
  test('affiche le total du mois et le classement, lié aux fiches organisation', () => {
    const wrapper = mount(AiUsageIndex, { props: props() })
    expect(wrapper.get('[data-testid="admin-ai-usage-total"]').text()).toBe(
      'admin.aiUsage.total(month:2026-12,2850000)'
    )

    const rows = wrapper.findAll('[data-testid="admin-ai-usage-organizations"] tbody tr')
    expect(rows).toHaveLength(2)
    const link = rows[0].get('a')
    expect(link.attributes('data-route')).toBe('admin.organizations.show')
    expect(JSON.parse(link.attributes('data-params') ?? '{}')).toEqual({ id: 9 })
    expect(rows[0].text()).toContain('settings.billing.planName.enterprise')
    expect(rows[0].text()).toContain('2000000')
  })

  test('quota illimité, part du quota en badge (alerte dès 80 %), fournisseur BYOK ou plateforme', () => {
    const rows = mount(AiUsageIndex, { props: props() }).findAll(
      '[data-testid="admin-ai-usage-organizations"] tbody tr'
    )
    expect(rows[0].text()).toContain('admin.aiUsage.unlimited')
    expect(rows[0].get('[data-testid="admin-ai-usage-share"]').text()).toBe('—')
    expect(rows[0].get('[data-testid="admin-ai-usage-provider"]').text()).toBe(
      'admin.aiUsage.byok(Claude)'
    )

    const share = rows[1].get('[data-testid="admin-ai-usage-share"]')
    expect(share.text()).toBe('85%')
    expect(share.get('span').classes()).toContain('bg-peach-100')
    expect(rows[1].get('[data-testid="admin-ai-usage-provider"]').text()).toBe(
      'admin.aiUsage.platformKey'
    )
  })

  test('usage BYOK hors quota (#1132) : affiché à part sous le total et sous les tokens', () => {
    const byok = { ...enterprise, byokTokensUsed: 120_000 }
    const wrapper = mount(AiUsageIndex, {
      props: props({
        organizationByokTokens: 120_000,
        organizations: {
          data: [byok, pro],
          meta: { total: 2, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    expect(wrapper.get('[data-testid="admin-ai-usage-total-byok"]').text()).toBe(
      'admin.aiUsage.totalByok(120000)'
    )
    const rows = wrapper.findAll('[data-testid="admin-ai-usage-organizations"] tbody tr')
    expect(rows[0].get('[data-testid="admin-ai-usage-byok-tokens"]').text()).toBe(
      'admin.aiUsage.byokTokens(120000)'
    )
    expect(rows[1].find('[data-testid="admin-ai-usage-byok-tokens"]').exists()).toBe(false)
  })

  test('sans usage BYOK : aucune ligne BYOK', () => {
    const wrapper = mount(AiUsageIndex, { props: props() })
    expect(wrapper.find('[data-testid="admin-ai-usage-total-byok"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-ai-usage-byok-tokens"]').exists()).toBe(false)
  })

  test('quota dépassé : badge danger', () => {
    const over = { ...pro, tokensUsed: 1_200_000, quotaShare: 1.2 }
    const wrapper = mount(AiUsageIndex, {
      props: props({
        organizations: {
          data: [over],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const share = wrapper.get('[data-testid="admin-ai-usage-share"]')
    expect(share.text()).toBe('120%')
    expect(share.get('span').classes()).toContain('bg-coral-100')
  })

  test('signale une surcharge active du quota et sa date de fin (#1140)', () => {
    const selector = '[data-testid="admin-ai-usage-quota-override"]'
    const plain = mount(AiUsageIndex, { props: props() })
    expect(plain.find(selector).exists()).toBe(false)

    const boosted = { ...pro, quota: 3_000_000, quotaOverrideExpiresAt: '2027-01-31T23:59:59Z' }
    const wrapper = mount(AiUsageIndex, {
      props: props({
        organizations: {
          data: [boosted],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    expect(wrapper.get(selector).text()).toBe(
      'admin.aiUsage.quotaOverride(date:2027-01-31T23:59:59Z)'
    )
  })

  test('part arrondie vers le bas : 99,6 % reste « 99 % » en alerte, BYOK compris', () => {
    const almost = {
      ...pro,
      tokensUsed: 996_000,
      quotaShare: 0.996,
      byokProvider: 'openai' as const,
    }
    const wrapper = mount(AiUsageIndex, {
      props: props({
        organizations: {
          data: [almost],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const share = wrapper.get('[data-testid="admin-ai-usage-share"]')
    expect(share.text()).toBe('99%')
    expect(share.get('span').classes()).toContain('bg-peach-100')
    expect(wrapper.get('[data-testid="admin-ai-usage-provider"]').text()).toBe(
      'admin.aiUsage.byok(ChatGPT)'
    )
  })

  test('aucune organisation : état vide, sans tableau', () => {
    const wrapper = mount(AiUsageIndex, {
      props: props({
        organizationTokens: 0,
        organizations: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(wrapper.text()).toContain('admin.aiUsage.empty')
    expect(wrapper.find('[data-testid="admin-ai-usage-organizations"]').exists()).toBe(false)
  })

  test('le sélecteur de mois propose les mois servis et revient à la page 1', async () => {
    const wrapper = mount(AiUsageIndex, {
      props: props({ filters: { month: '2026-12', page: 3 } }),
    })
    const select = wrapper.get('[data-testid="admin-ai-usage-month"] select')
    const options = select.findAll('option').filter((o) => o.attributes('value'))
    expect(options.map((o) => o.attributes('value'))).toEqual(['2026-12', '2026-11', '2026-10'])
    expect(options[1].text()).toBe('month:2026-11')

    await select.setValue('2026-10')
    expect(visits.calls).toEqual([['/admin/ai-usage', { month: '2026-10', page: 1 }]])
  })

  test('la pagination garde le mois', async () => {
    const wrapper = mount(AiUsageIndex, {
      props: props({
        organizations: {
          data: [pro],
          meta: { total: 30, perPage: 25, currentPage: 1, lastPage: 2 },
        },
      }),
    })
    const next = wrapper.findAll('button').find((button) => button.text() === 'Next')
    await next!.trigger('click')
    expect(visits.calls).toEqual([['/admin/ai-usage', { month: '2026-12', page: 2 }]])
  })

  test('usage public : totaux par surface et détail par jour, ou état vide', () => {
    const wrapper = mount(AiUsageIndex, { props: props() })
    const totals = wrapper.get('[data-testid="admin-ai-usage-public-totals"]').text()
    expect(totals).toContain('admin.aiUsage.surfaces.diagnosis')
    expect(totals).toContain('admin.aiUsage.public.counters(5,40000)')
    expect(totals).toContain('admin.aiUsage.public.counters(0,0)')
    const days = wrapper.get('[data-testid="admin-ai-usage-public-days"]').text()
    expect(days).toContain('date:2026-12-02')

    const empty = mount(AiUsageIndex, {
      props: props({
        public: { totals: { diagnosis: zero, part_search: zero }, days: [] },
      }),
    })
    expect(empty.text()).toContain('admin.aiUsage.public.empty')
    expect(empty.find('[data-testid="admin-ai-usage-public-days"]').exists()).toBe(false)
  })

  test('évolution : un mois par ligne, barres proportionnelles au mois le plus chargé', () => {
    const history = mount(AiUsageIndex, { props: props() }).get(
      '[data-testid="admin-ai-usage-history"]'
    )
    const items = history.findAll('li')
    expect(items).toHaveLength(2)
    expect(items[1].text()).toContain('month:2026-12')
    expect(items[1].text()).toContain('admin.aiUsage.history.detail(400,300,100)')
    const bars = items[1].findAll('.h-full')
    expect(bars[0].attributes('style')).toContain('width: 75%')
    expect(bars[1].attributes('style')).toContain('width: 25%')
    expect(items[0].findAll('.h-full')[0].attributes('style')).toContain('width: 0%')
  })

  test('ventilation par feature : tokens, part du total, clé BYOK à part (#1346)', () => {
    const rows = mount(AiUsageIndex, { props: props() }).findAll(
      '[data-testid="admin-ai-usage-features"] tbody tr'
    )
    expect(rows).toHaveLength(3)
    expect(rows[0].text()).toContain('admin.aiUsage.features.names.boat_suggestions')
    expect(rows[0].text()).toContain('75%')
    expect(rows[0].text()).not.toContain('admin.aiUsage.byokTokens')
    expect(rows[1].text()).toContain('admin.aiUsage.byokTokens(40)')
    expect(rows[2].text()).toContain('admin.aiUsage.features.names.unattributed')

    const empty = mount(AiUsageIndex, { props: props({ features: [] }) })
    expect(empty.find('[data-testid="admin-ai-usage-features"]').exists()).toBe(false)
  })
})
