import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Écran Organisations du back-office plateforme (#1123) : liste filtrable et
 * fiche en lecture seule.
 */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/organizations', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  useForm: (initial: Record<string, unknown>) => ({
    ...initial,
    errors: {},
    processing: false,
    transform() {
      return this
    },
    put: vi.fn(),
    reset: vi.fn(),
  }),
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
  useNumberFormat: () => ({ formatNumber: (v: number) => String(v) }),
}))

vi.mock('~/composables/use_byte_format', () => ({
  useByteFormat: () => ({ formatStorageSize: (v: number) => `${v} o` }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDate: (v: string) => `date:${v.slice(0, 10)}` }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template:
      '<a data-inertia-link :data-route="route" :data-params="JSON.stringify(params ?? {})"><slot /></a>',
    props: ['href', 'route', 'params', 'ariaCurrent'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import OrganizationsIndex from '../../inertia/pages/admin/organizations/index.vue'
import OrganizationShow from '../../inertia/pages/admin/organizations/show.vue'
import type {
  AdminOrganizationDetail,
  AdminOrganizationRow,
  AdminOrganizationsIndexProps,
} from '../../shared/types/admin'

const row: AdminOrganizationRow = {
  id: 7,
  name: 'Marina Bleue',
  slug: 'marina-bleue',
  plan: 'pro',
  subscriptionStatus: 'past_due',
  memberCount: 3,
  boatCount: 5,
  storageUsedBytes: 2048,
  createdAt: '2026-11-02T08:00:00.000Z',
  deletionRequestedAt: null,
}

function indexProps(
  over: Partial<AdminOrganizationsIndexProps> = {}
): AdminOrganizationsIndexProps {
  return {
    organizations: {
      data: [row],
      meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
    },
    filters: { q: '', plan: '', deletion: '', page: 1 },
    ...over,
  }
}

beforeEach(() => {
  visits.calls = []
})

describe('admin/organizations/index', () => {
  test('affiche une ligne par organisation, liée à sa fiche', () => {
    const wrapper = mount(OrganizationsIndex, { props: indexProps() })
    const table = wrapper.get('[data-testid="admin-organizations-table"]')

    const link = table.get('a')
    expect(link.attributes('data-route')).toBe('admin.organizations.show')
    expect(JSON.parse(link.attributes('data-params') ?? '{}')).toEqual({ id: 7 })
    expect(table.text()).toContain('Marina Bleue')
    expect(table.text()).toContain('settings.billing.planName.pro')
    expect(table.text()).toContain('settings.billing.subscription.status.past_due')
    expect(table.text()).toContain('2048 o')
    expect(table.text()).toContain('date:2026-11-02')
    expect(wrapper.text()).toContain('admin.organizations.count(1,1)')
  })

  test('signale une suppression programmée et l’absence d’abonnement', () => {
    const wrapper = mount(OrganizationsIndex, {
      props: indexProps({
        organizations: {
          data: [{ ...row, subscriptionStatus: null, deletionRequestedAt: '2026-12-01T00:00:00Z' }],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    expect(wrapper.find('[data-testid="admin-organization-pending-deletion"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('admin.organizations.noSubscription')
  })

  test('état vide sans résultat, sans pagination', () => {
    const wrapper = mount(OrganizationsIndex, {
      props: indexProps({
        organizations: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(wrapper.text()).toContain('admin.organizations.empty')
    expect(wrapper.find('[data-testid="admin-organizations-table"]').exists()).toBe(false)
  })

  test('changer de page garde les filtres', async () => {
    const wrapper = mount(OrganizationsIndex, {
      props: indexProps({
        organizations: {
          data: [row],
          meta: { total: 30, perPage: 25, currentPage: 1, lastPage: 2 },
        },
        filters: { q: 'mar', plan: 'pro', deletion: '', page: 1 },
      }),
    })
    const next = wrapper.findAll('button').find((button) => button.text() === 'Next')
    await next?.trigger('click')

    expect(visits.calls).toEqual([
      ['/admin/organizations', { q: 'mar', plan: 'pro', deletion: '', page: 2 }],
    ])
  })

  test('filtrer par plan revient en page 1', async () => {
    const wrapper = mount(OrganizationsIndex, {
      props: indexProps({ filters: { q: '', plan: '', deletion: '', page: 3 } }),
    })
    const select = wrapper.get('[data-testid="admin-organizations-toolbar"]').findAll('select')[0]
    await select.setValue('enterprise')

    expect(visits.calls.at(-1)).toEqual([
      '/admin/organizations',
      { q: '', plan: 'enterprise', deletion: '', page: 1 },
    ])
  })
})

describe('admin/organizations/show', () => {
  const detail: AdminOrganizationDetail = {
    id: 7,
    name: 'Marina Bleue',
    slug: 'marina-bleue',
    plan: 'pro',
    type: 'marina',
    fleetSize: '5-20',
    currency: 'EUR',
    requireTwoFactor: true,
    ssoDomain: null,
    storageUsedBytes: 4096,
    createdAt: '2026-10-01T00:00:00.000Z',
    deletionRequestedAt: null,
    subscription: {
      status: 'active',
      planTier: 'pro',
      billingInterval: 'year',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: '2027-10-01T00:00:00.000Z',
      offered: null,
      hasPaymentMethod: true,
    },
    modules: [
      { module: 'charter', source: 'subscription', quantity: 1 },
      { module: 'crm_invoicing', source: 'granted', quantity: 1 },
    ],
    members: [
      {
        userId: 1,
        fullName: 'Ada Lovelace',
        email: 'ada@example.test',
        role: 'admin',
        joinedAt: '2026-10-01T00:00:00.000Z',
      },
      {
        userId: 2,
        fullName: null,
        email: 'bob@example.test',
        role: 'mechanic',
        joinedAt: '2026-10-02T00:00:00.000Z',
      },
    ],
    boatCount: 5,
    aiTokens: { month: '2026-12', used: 1234, byokUsed: 0 },
    aiQuota: { planLimit: 1_000_000, override: null },
    flagOverrides: [{ flag: 'csvImport', label: 'Import CSV', enabled: false }],
    ownerInvitation: null,
  }

  function mountShow(over: Partial<AdminOrganizationDetail> = {}) {
    return mount(OrganizationShow, { props: { organization: { ...detail, ...over } } })
  }

  test('rend compteurs et identité', () => {
    const wrapper = mountShow()
    const counters = wrapper.get('[data-testid="admin-organization-counters"]').text()
    expect(counters).toContain('2')
    expect(counters).toContain('5')
    expect(counters).toContain('4096 o')
    expect(counters).toContain('1234')

    const identity = wrapper.get('[data-testid="admin-organization-identity"]').text()
    expect(identity).toContain('marina-bleue')
    expect(identity).toContain('auth.signup.orgTypes.marina')
    expect(identity).toContain('5-20')
    expect(identity).toContain('admin.organizations.show.yes')
    expect(identity).toContain('admin.organizations.show.none')
  })

  test('signale à part les tokens payés par la clé BYOK de l’org (#1132)', () => {
    const hint = '[data-testid="admin-organization-counter-aiTokens-hint"]'
    expect(mountShow().find(hint).exists()).toBe(false)

    const byok = mountShow({ aiTokens: { month: '2026-12', used: 1234, byokUsed: 56 } })
    expect(byok.get(hint).text()).toBe('admin.organizations.show.aiTokensByok(56)')
  })

  test('rend abonnement, renouvellement et modules (offert signalé)', () => {
    const billing = mountShow().get('[data-testid="admin-organization-billing"]').text()
    expect(billing).toContain('settings.billing.subscription.status.active')
    expect(billing).toContain('admin.organizations.show.interval.year')
    expect(billing).toContain('admin.organizations.show.renewsAt')
    expect(billing).toContain('date:2027-10-01')
    expect(billing).toContain('admin.organizations.modules.charter')
    expect(billing).toContain('admin.organizations.modules.crm_invoicing')
    expect(billing).toContain('admin.organizations.show.granted')
  })

  test('abonnement résilié en fin de période, ou absent', () => {
    const ending = mountShow({
      subscription: { ...detail.subscription!, cancelAtPeriodEnd: true },
    })
    expect(ending.text()).toContain('admin.organizations.show.endsAt')

    const none = mountShow({ subscription: null, modules: [] })
    expect(none.text()).toContain('admin.organizations.noSubscription')
  })

  test('liste les membres avec leur rôle', () => {
    const members = mountShow().get('[data-testid="admin-organization-members"]').text()
    expect(members).toContain('Ada Lovelace')
    expect(members).toContain('settings.members.roles.admin')
    expect(members).toContain('settings.members.noName')
    expect(members).toContain('settings.members.roles.mechanic')
  })

  test('chaque membre renvoie vers sa fiche utilisateur (#1124)', () => {
    const links = mountShow().get('[data-testid="admin-organization-members"]').findAll('a')
    expect(links.map((link) => link.attributes('data-route'))).toEqual([
      'admin.users.show',
      'admin.users.show',
    ])
    expect(JSON.parse(links[1].attributes('data-params') ?? '{}')).toEqual({ id: 2 })
  })

  test('les exceptions de flags renvoient vers l’écran du flag', () => {
    const flags = mountShow().get('[data-testid="admin-organization-flags"]')
    const link = flags.get('a')
    expect(link.attributes('data-route')).toBe('admin.featureFlags.show')
    expect(JSON.parse(link.attributes('data-params') ?? '{}')).toEqual({ flag: 'csvImport' })
    expect(flags.text()).toContain('admin.featureFlags.overrides.forcedOff')

    const empty = mountShow({ flagOverrides: [] })
    expect(empty.text()).toContain('admin.organizations.show.noFlagOverrides')
  })

  test('alerte quand une suppression est programmée', () => {
    expect(mountShow().find('[data-testid="admin-organization-deletion-alert"]').exists()).toBe(
      false
    )
    const pending = mountShow({ deletionRequestedAt: '2026-12-10T00:00:00.000Z' })
    expect(pending.get('[data-testid="admin-organization-deletion-alert"]').text()).toContain(
      'date:2026-12-10'
    )
  })
})
