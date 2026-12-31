import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Abonnement et modules offerts depuis la fiche du back-office : l'écran ne
 * propose que le possible, et rien ne part avant la confirmation.
 */

const mutations = vi.hoisted(() => ({
  calls: [] as Array<[string, string, Record<string, unknown>]>,
}))

vi.mock('@inertiajs/vue3', () => ({
  router: {
    put: (url: string, data: Record<string, unknown>) => mutations.calls.push(['put', url, data]),
  },
  useForm: (initial: Record<string, unknown>) => {
    let transformFn: ((data: Record<string, unknown>) => Record<string, unknown>) | null = null
    const form: Record<string, unknown> = { ...initial, errors: {}, processing: false }
    const send = (method: string) => (url: string) => {
      const data = Object.fromEntries(Object.keys(initial).map((key) => [key, form[key]]))
      mutations.calls.push([method, url, transformFn ? transformFn(data) : data])
    }
    form.post = send('post')
    form.put = send('put')
    form.reset = vi.fn()
    form.transform = (fn: typeof transformFn) => {
      transformFn = fn
      return form
    }
    return reactive(form)
  },
}))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
  }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDate: (v: string) => `date:${v.slice(0, 10)}` }),
}))

import { reactive } from 'vue'
import AdminOrganizationBilling from '../../inertia/components/admin/organizations/AdminOrganizationBilling.vue'
import AdminOrganizationGrantedModules from '../../inertia/components/admin/organizations/AdminOrganizationGrantedModules.vue'
import AdminOrganizationSubscription from '../../inertia/components/admin/organizations/AdminOrganizationSubscription.vue'
import type {
  AdminOrganizationDetail,
  AdminOrganizationSubscription as SubscriptionInfo,
} from '../../shared/types/admin'

const live: SubscriptionInfo = {
  status: 'active',
  planTier: 'pro',
  billingInterval: 'month',
  cancelAtPeriodEnd: false,
  currentPeriodEnd: '2027-01-31T00:00:00.000Z',
  offered: null,
  hasPaymentMethod: true,
}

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
  members: [],
  boatCount: 0,
  aiTokens: { month: '2026-12', used: 0, byokUsed: 0 },
  aiQuota: { planLimit: 1_000_000, override: null },
  flagOverrides: [],
  ownerInvitation: null,
}

const BASE = '/admin/organizations/7'
const KEY = 'admin.organizations'

async function confirm(label: string) {
  // La modale est la dernière rendue : le bouton de la carte peut porter le même libellé.
  const button = [...document.body.querySelectorAll('button')]
    .filter((el) => el.textContent?.trim() === label)
    .at(-1)
  expect(button, label).toBeDefined()
  button!.click()
  await Promise.resolve()
}

beforeEach(() => {
  mutations.calls = []
  document.body.innerHTML = ''
})

describe('AdminOrganizationSubscription', () => {
  const mountCard = (over: Partial<AdminOrganizationDetail> = {}) =>
    mount(AdminOrganizationSubscription, {
      props: { organization: { ...detail, ...over } },
      attachTo: document.body,
    })
  const durationsOf = (wrapper: ReturnType<typeof mountCard>, testid: string) =>
    wrapper
      .get(`[data-testid="${testid}"]`)
      .findAll('option')
      .map((option) => option.attributes('value'))
      .filter(Boolean)

  test('sans abonnement : offre envoyée après confirmation seulement', async () => {
    const wrapper = mountCard({ plan: 'starter' })
    expect(wrapper.find('[data-testid="admin-subscription-plan-submit"]').exists()).toBe(false)
    const form = wrapper.get('[data-testid="admin-subscription-offer"]')
    const [plan, duration] = form.findAll('select')
    expect(form.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(duration.findAll('option').filter((o) => o.attributes('value'))).toHaveLength(25)

    await plan.setValue('enterprise')
    await duration.setValue('6')
    await form.trigger('submit')
    expect(mutations.calls).toEqual([])
    expect(document.body.textContent).toContain(
      `${KEY}.subscription.offerMessage(settings.billing.planName.enterprise,${KEY}.subscription.months(6))`
    )

    await confirm(`${KEY}.subscription.offerConfirm`)
    expect(mutations.calls).toEqual([
      ['post', `${BASE}/subscription`, { planTier: 'enterprise', duration: '6' }],
    ])
  })

  test('un abonnement terminé peut être offert de nouveau', () => {
    const wrapper = mountCard({ subscription: { ...live, status: 'canceled' } })
    expect(wrapper.find('[data-testid="admin-subscription-offer"]').exists()).toBe(true)
  })

  test('abonnement Pro en cours : passage à Entreprise', async () => {
    const wrapper = mountCard({ subscription: live })
    expect(wrapper.find('[data-testid="admin-subscription-offer"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-subscription-plan-submit"]').trigger('click')
    expect(mutations.calls).toEqual([])
    await confirm(`${KEY}.subscription.planConfirm`)

    expect(mutations.calls).toEqual([
      ['put', `${BASE}/subscription/plan`, { planTier: 'enterprise' }],
    ])
  })

  test('mois offerts sur un abonnement en cours', async () => {
    const wrapper = mountCard({ subscription: live })
    const form = wrapper.get('[data-testid="admin-subscription-free-period"]')
    await form.get('select').setValue('forever')
    await form.trigger('submit')
    await confirm(`${KEY}.subscription.freePeriodConfirm`)

    expect(mutations.calls).toEqual([
      ['post', `${BASE}/subscription/free-period`, { duration: 'forever' }],
    ])
  })

  test('facturation annuelle : seule l’offre sans limite est proposée', () => {
    const wrapper = mountCard({ subscription: { ...live, billingInterval: 'year' } })
    expect(durationsOf(wrapper, 'admin-subscription-free-period')).toEqual(['forever'])
  })

  test.each([
    [{ status: 'past_due' as const }, 'blockedPastDue'],
    [{ cancelAtPeriodEnd: true }, 'blockedCanceling'],
  ])('mois offerts bloqués : %o', (over, key) => {
    const wrapper = mountCard({ subscription: { ...live, ...over } })
    expect(wrapper.find('[data-testid="admin-subscription-free-period"]').exists()).toBe(false)
    expect(wrapper.text()).toContain(`${KEY}.subscription.${key}`)
  })

  test('non réglé ou suppression programmée : une explication, aucun bouton', () => {
    const unsettled = mountCard({ subscription: { ...live, status: 'unpaid' } })
    expect(unsettled.text()).toContain(`${KEY}.subscription.unsettled`)
    expect(unsettled.findAll('button')).toHaveLength(0)

    const leaving = mountCard({ deletionRequestedAt: '2026-12-30T00:00:00.000Z' })
    expect(leaving.text()).toContain(`${KEY}.management.pendingDeletion`)
    expect(leaving.findAll('button')).toHaveLength(0)
  })
})

describe('AdminOrganizationGrantedModules', () => {
  const mountCard = (over: Partial<AdminOrganizationDetail> = {}) =>
    mount(AdminOrganizationGrantedModules, {
      props: { organization: { ...detail, ...over } },
      attachTo: document.body,
    })

  test('offrir un module, puis des bateaux supplémentaires', async () => {
    const wrapper = mountCard()
    await wrapper.get('[data-testid="admin-grant-charter"]').trigger('click')
    expect(mutations.calls).toEqual([])
    await confirm(`${KEY}.grantedModules.grant`)

    const boats = wrapper.get('[data-testid="admin-granted-module-extra_boats"]')
    await boats.get('input').setValue('4')
    await boats.get('form').trigger('submit')
    await confirm(`${KEY}.grantedModules.grant`)

    expect(mutations.calls).toEqual([
      ['put', `${BASE}/granted-module`, { module: 'charter', quantity: 1 }],
      ['put', `${BASE}/granted-module`, { module: 'extra_boats', quantity: 4 }],
    ])
  })

  test('retirer un module offert ; un module facturé n’a aucun bouton', async () => {
    const wrapper = mountCard({
      modules: [
        { module: 'charter', source: 'granted', quantity: 1 },
        { module: 'crm_invoicing', source: 'subscription', quantity: 1 },
      ],
    })
    const billed = wrapper.get('[data-testid="admin-granted-module-crm_invoicing"]')
    expect(billed.findAll('button')).toHaveLength(0)

    await wrapper.get('[data-testid="admin-revoke-charter"]').trigger('click')
    await confirm(`${KEY}.grantedModules.remove`)
    expect(mutations.calls).toEqual([
      ['put', `${BASE}/granted-module`, { module: 'charter', quantity: 0 }],
    ])
  })

  test('hors plan Pro : seul le retrait d’un module encore offert est possible', () => {
    const wrapper = mountCard({
      plan: 'enterprise',
      modules: [{ module: 'extra_boats', source: 'granted', quantity: 3 }],
    })
    expect(wrapper.findAll('li')).toHaveLength(1)
    expect(wrapper.text()).toContain(`${KEY}.grantedModules.requiresPro`)
    expect(wrapper.findAll('button')).toHaveLength(1)
    expect(wrapper.find('[data-testid="admin-revoke-extra_boats"]').exists()).toBe(true)
  })
})

describe('AdminOrganizationBilling — offre en cours', () => {
  const offeredText = (over: Partial<SubscriptionInfo>) => {
    const row = mount(AdminOrganizationBilling, {
      props: { organization: { ...detail, subscription: { ...live, ...over } } },
    }).find('[data-testid="admin-organization-offered"]')
    return row.exists() ? row.text() : null
  }

  test('date de fin et alerte sans carte ; rien sans offre', () => {
    const endsAt = '2027-03-31T00:00:00.000Z'
    expect(offeredText({})).toBeNull()
    expect(offeredText({ offered: { endsAt }, hasPaymentMethod: false })).toMatch(
      /offeredUntil\(date:2027-03-31\)[\s\S]*offeredNoCard/
    )
    expect(offeredText({ offered: { endsAt } })).not.toContain('offeredNoCard')
    expect(offeredText({ offered: { endsAt: null }, hasPaymentMethod: false })).toBe(
      `${KEY}.show.offered${KEY}.subscription.forever`
    )
  })
})
