import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Gestion d'une organisation depuis sa fiche du back-office (#1140) :
 * transfert de propriété et surcharge temporaire du quota IA. Rien ne part
 * avant la confirmation ; le serveur rejoue les garde-fous.
 */

const mutations = vi.hoisted(() => ({
  calls: [] as Array<[string, string, Record<string, unknown> | undefined]>,
}))

vi.mock('@inertiajs/vue3', () => ({
  router: {
    post: (url: string, data: Record<string, unknown>) => mutations.calls.push(['post', url, data]),
    delete: (url: string) => mutations.calls.push(['delete', url, undefined]),
  },
  useForm: <T extends Record<string, unknown>>(initial: T) => {
    let transformFn: ((data: T) => Record<string, unknown>) | null = null
    const form = {
      ...initial,
      errors: {} as Record<string, string | undefined>,
      processing: false,
      transform(fn: (data: T) => Record<string, unknown>) {
        transformFn = fn
        return form
      },
      put(url: string) {
        const { tokensPerMonth, expiresOn } = form as unknown as T
        const data = { tokensPerMonth, expiresOn } as unknown as T
        mutations.calls.push(['put', url, transformFn ? transformFn(data) : data])
      },
      reset: vi.fn(),
    }
    return form
  },
}))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
  }),
}))

vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({ formatNumber: (v: number) => String(v) }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDate: (v: string) => `date:${v.slice(0, 10)}` }),
}))

import AdminOrganizationAiQuota from '../../inertia/components/admin/organizations/AdminOrganizationAiQuota.vue'
import AdminOrganizationOwnership from '../../inertia/components/admin/organizations/AdminOrganizationOwnership.vue'
import type { AdminOrganizationDetail } from '../../shared/types/admin'

const detail: AdminOrganizationDetail = {
  id: 7,
  name: 'Marina Bleue',
  slug: 'marina-bleue',
  plan: 'pro',
  type: null,
  fleetSize: null,
  currency: 'EUR',
  requireTwoFactor: false,
  ssoDomain: null,
  storageUsedBytes: 0,
  createdAt: '2026-10-01T00:00:00.000Z',
  deletionRequestedAt: null,
  subscription: null,
  modules: [],
  members: [
    { userId: 1, fullName: 'Ada', email: 'ada@x.test', role: 'admin', joinedAt: '2026-10-01' },
    { userId: 2, fullName: 'Bob', email: 'bob@x.test', role: 'member', joinedAt: '2026-10-01' },
    { userId: 3, fullName: null, email: 'meca@x.test', role: 'mechanic', joinedAt: '2026-10-01' },
    {
      userId: 4,
      fullName: 'Owen',
      email: 'own@x.test',
      role: 'boat_owner',
      joinedAt: '2026-10-01',
    },
  ],
  boatCount: 0,
  aiTokens: { month: '2026-12', used: 0, byokUsed: 0 },
  aiQuota: { planLimit: 1_000_000, override: null },
  flagOverrides: [],
  ownerInvitation: null,
}

/** Clique le bouton de la modale ouverte qui porte ce libellé. */
async function clickModalButton(label: string) {
  const button = [...document.body.querySelectorAll('button')].find(
    (el) => el.textContent?.trim() === label
  )
  expect(button, label).toBeDefined()
  button!.click()
  await Promise.resolve()
}

beforeEach(() => {
  mutations.calls = []
  document.body.innerHTML = ''
})

describe('AdminOrganizationOwnership', () => {
  function mountCard(over: Partial<AdminOrganizationDetail> = {}) {
    return mount(AdminOrganizationOwnership, {
      props: { organization: { ...detail, ...over } },
      attachTo: document.body,
    })
  }

  test('ne propose que les membres et mécaniciens', () => {
    const options = mountCard()
      .get('[data-testid="admin-organization-ownership"] select')
      .findAll('option')
      .map((option) => option.attributes('value'))
      .filter((value) => value !== '')
    expect(options).toEqual(['2', '3'])
  })

  test('rien avant la confirmation, puis POST du membre choisi', async () => {
    const wrapper = mountCard()
    await wrapper.get('select').setValue('2')
    await wrapper.get('form').trigger('submit')

    expect(mutations.calls).toEqual([])
    expect(document.body.textContent).toContain('admin.organizations.ownership.confirmMessage')

    await clickModalButton('admin.organizations.ownership.confirm')
    expect(mutations.calls).toEqual([['post', '/admin/organizations/7/ownership', { userId: 2 }]])
    wrapper.unmount()
  })

  test('sans candidat ou à la suppression programmée : pas de formulaire', () => {
    const lone = mountCard({ members: [detail.members[0]] })
    expect(lone.find('form').exists()).toBe(false)
    expect(lone.text()).toContain('admin.organizations.ownership.noCandidates')
    lone.unmount()

    const pending = mountCard({ deletionRequestedAt: '2026-12-01T00:00:00Z' })
    expect(pending.find('form').exists()).toBe(false)
    expect(pending.text()).toContain('admin.organizations.management.pendingDeletion')
    pending.unmount()
  })
})

describe('AdminOrganizationAiQuota', () => {
  function mountCard(over: Partial<AdminOrganizationDetail> = {}) {
    return mount(AdminOrganizationAiQuota, {
      props: { organization: { ...detail, ...over } },
      attachTo: document.body,
    })
  }

  test('affiche le plafond du plan et la surcharge active avec sa date de fin', () => {
    const wrapper = mountCard({
      aiQuota: {
        planLimit: 1_000_000,
        override: { tokensPerMonth: 3_000_000, expiresAt: '2027-01-31T23:59:59.999Z' },
      },
    })
    expect(wrapper.text()).toContain('1000000')
    expect(wrapper.get('[data-testid="admin-ai-quota-override"]').text()).toContain(
      'admin.organizations.aiQuota.overrideValue(3000000,date:2027-01-31)'
    )
    expect(wrapper.find('[data-testid="admin-ai-quota-remove"]').exists()).toBe(true)
    wrapper.unmount()
  })

  test('applique une surcharge après confirmation : PUT avec un nombre et la date', async () => {
    const wrapper = mountCard()
    expect(wrapper.find('[data-testid="admin-ai-quota-remove"]').exists()).toBe(false)
    await wrapper.get('input[data-testid="admin-ai-quota-tokens"]').setValue('2500000')
    await wrapper.get('input[data-testid="admin-ai-quota-expires"]').setValue('2027-01-15')
    await wrapper.get('form').trigger('submit')

    expect(mutations.calls).toEqual([])
    await clickModalButton('admin.organizations.aiQuota.setConfirm')
    expect(mutations.calls).toEqual([
      [
        'put',
        '/admin/organizations/7/ai-quota-override',
        { tokensPerMonth: 2_500_000, expiresOn: '2027-01-15' },
      ],
    ])
    wrapper.unmount()
  })

  test('retire la surcharge après confirmation', async () => {
    const wrapper = mountCard({
      aiQuota: {
        planLimit: 1_000_000,
        override: { tokensPerMonth: 3_000_000, expiresAt: '2027-01-31T23:59:59.999Z' },
      },
    })
    await wrapper.get('[data-testid="admin-ai-quota-remove"]').trigger('click')
    expect(mutations.calls).toEqual([])

    await clickModalButton('admin.organizations.aiQuota.removeConfirm')
    expect(mutations.calls).toEqual([
      ['delete', '/admin/organizations/7/ai-quota-override', undefined],
    ])
    wrapper.unmount()
  })

  test('plan sans plafond : rien à surcharger, pas de formulaire', () => {
    const wrapper = mountCard({ plan: 'enterprise', aiQuota: { planLimit: null, override: null } })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('admin.organizations.aiQuota.notApplicable')
    wrapper.unmount()
  })
})
