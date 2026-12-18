import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Écran Utilisateurs du back-office plateforme (#1124) : liste filtrable,
 * fiche et ses actions de support (#1135).
 */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))
const mutations = vi.hoisted(() => ({ calls: [] as Array<[string, string]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/users', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: {
    get: vi.fn(),
    post: (url: string) => mutations.calls.push(['post', url]),
    delete: (url: string) => mutations.calls.push(['delete', url]),
  },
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

import UsersIndex from '../../inertia/pages/admin/users/index.vue'
import UserShow from '../../inertia/pages/admin/users/show.vue'
import type {
  AdminUserDetail,
  AdminUserFilters,
  AdminUserRow,
  AdminUsersIndexProps,
} from '../../shared/types/admin'

const filters: AdminUserFilters = {
  q: '',
  twoFactor: '',
  sso: '',
  platformAdmin: '',
  anonymized: '',
  suspended: '',
  page: 1,
}

const row: AdminUserRow = {
  id: 12,
  fullName: 'Ada Lovelace',
  email: 'ada@example.test',
  organizations: [{ id: 7, name: 'Marina Bleue' }],
  twoFactorEnabled: true,
  hasSso: true,
  isPlatformAdmin: false,
  lastLoginAt: '2026-12-10T09:30:00.000Z',
  createdAt: '2026-11-02T08:00:00.000Z',
  anonymizedAt: null,
  suspendedAt: null,
  deletionScheduledFor: null,
}

function indexProps(over: Partial<AdminUsersIndexProps> = {}): AdminUsersIndexProps {
  return {
    users: { data: [row], meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 } },
    filters,
    ...over,
  }
}

beforeEach(() => {
  visits.calls = []
  mutations.calls = []
  document.body.innerHTML = ''
})

describe('admin/users/index', () => {
  test('affiche une ligne par compte, liée à sa fiche et à ses organisations', () => {
    const wrapper = mount(UsersIndex, { props: indexProps() })
    const table = wrapper.get('[data-testid="admin-users-table"]')
    const links = table.findAll('a')

    expect(links[0].attributes('data-route')).toBe('admin.users.show')
    expect(JSON.parse(links[0].attributes('data-params') ?? '{}')).toEqual({ id: 12 })
    expect(links[1].attributes('data-route')).toBe('admin.organizations.show')
    expect(JSON.parse(links[1].attributes('data-params') ?? '{}')).toEqual({ id: 7 })
    expect(table.text()).toContain('Ada Lovelace')
    expect(table.text()).toContain('ada@example.test')
    expect(table.text()).toContain('admin.users.badges.twoFactor')
    expect(table.text()).toContain('admin.users.badges.sso')
    expect(table.text()).not.toContain('admin.users.badges.platformAdmin')
    expect(table.text()).toContain('datetime:2026-12-10T09:30')
    expect(table.text()).toContain('date:2026-11-02')
    expect(wrapper.text()).toContain('admin.users.count(1,1)')
  })

  test('compte sans nom, sans organisation, jamais connecté, anonymisé, admin', () => {
    const wrapper = mount(UsersIndex, {
      props: indexProps({
        users: {
          data: [
            {
              ...row,
              fullName: null,
              organizations: [],
              lastLoginAt: null,
              twoFactorEnabled: false,
              hasSso: false,
              isPlatformAdmin: true,
              anonymizedAt: '2026-12-01T00:00:00.000Z',
              suspendedAt: '2026-12-02T00:00:00.000Z',
            },
          ],
          meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
        },
      }),
    })
    const text = wrapper.get('[data-testid="admin-users-table"]').text()
    expect(text).toContain('settings.members.noName')
    expect(text).toContain('admin.users.noOrganization')
    expect(text).toContain('admin.users.neverLoggedIn')
    expect(text).toContain('admin.users.badges.anonymized')
    expect(text).toContain('admin.users.badges.platformAdmin')
    expect(text).toContain('admin.users.badges.suspended')
    expect(text).not.toContain('admin.users.badges.twoFactor')
  })

  test('état vide sans résultat', () => {
    const wrapper = mount(UsersIndex, {
      props: indexProps({
        users: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
      }),
    })
    expect(wrapper.text()).toContain('admin.users.empty')
    expect(wrapper.find('[data-testid="admin-users-table"]').exists()).toBe(false)
  })

  test('changer de page garde les filtres', async () => {
    const wrapper = mount(UsersIndex, {
      props: indexProps({
        users: { data: [row], meta: { total: 30, perPage: 25, currentPage: 1, lastPage: 2 } },
        filters: { ...filters, q: 'ada', sso: 'yes' },
      }),
    })
    const next = wrapper.findAll('button').find((button) => button.text() === 'Next')
    await next?.trigger('click')

    expect(visits.calls).toEqual([['/admin/users', { ...filters, q: 'ada', sso: 'yes', page: 2 }]])
  })

  test('chaque filtre revient en page 1', async () => {
    const wrapper = mount(UsersIndex, { props: indexProps({ filters: { ...filters, page: 3 } }) })
    const selects = wrapper.get('[data-testid="admin-users-toolbar"]').findAll('select')
    expect(selects).toHaveLength(5)

    await selects[0].setValue('yes')
    expect(visits.calls.at(-1)).toEqual(['/admin/users', { ...filters, twoFactor: 'yes', page: 1 }])
    await selects[1].setValue('no')
    expect(visits.calls.at(-1)?.[1]).toMatchObject({ sso: 'no', page: 1 })
    await selects[2].setValue('yes')
    expect(visits.calls.at(-1)?.[1]).toMatchObject({ platformAdmin: 'yes', page: 1 })
    await selects[3].setValue('yes')
    expect(visits.calls.at(-1)?.[1]).toMatchObject({ suspended: 'yes', page: 1 })
    await selects[4].setValue('only')
    expect(visits.calls.at(-1)?.[1]).toMatchObject({ anonymized: 'only', page: 1 })
  })
})

describe('admin/users/show', () => {
  const detail: AdminUserDetail = {
    id: 12,
    fullName: 'Ada Lovelace',
    email: 'ada@example.test',
    locale: 'fr',
    emailVerifiedAt: '2026-10-01T00:00:00.000Z',
    twoFactorEnabled: true,
    isPlatformAdmin: false,
    createdAt: '2026-10-01T00:00:00.000Z',
    lastLoginAt: '2026-12-10T09:30:00.000Z',
    deletionRequestedAt: null,
    deletionScheduledFor: null,
    deletionBlockedBy: [],
    anonymizedAt: null,
    suspendedAt: null,
    memberships: [
      {
        organizationId: 7,
        name: 'Marina Bleue',
        plan: 'pro',
        role: 'mechanic',
        joinedAt: '2026-10-02T00:00:00.000Z',
      },
    ],
    ssoIdentities: [
      { provider: 'google', linkedAt: '2026-10-03T00:00:00.000Z', lastLoginAt: null },
    ],
    sessions: { active: 2, lastSeenAt: '2026-12-11T18:00:00.000Z' },
  }

  function mountShow(over: Partial<AdminUserDetail> = {}) {
    return mount(UserShow, { props: { user: { ...detail, ...over } }, attachTo: document.body })
  }

  test('rend le compte', () => {
    const account = mountShow().get('[data-testid="admin-user-account"]').text()
    expect(account).toContain('ada@example.test')
    expect(account).toContain('admin.users.show.verifiedAt(date:2026-10-01)')
    expect(account).toContain('fr')
    expect(account).toContain('datetime:2026-12-10T09:30')
  })

  test('e-mail non vérifié, jamais connecté, sans nom : titre sur l’e-mail', () => {
    const wrapper = mountShow({ emailVerifiedAt: null, lastLoginAt: null, fullName: null })
    const account = wrapper.get('[data-testid="admin-user-account"]').text()
    expect(account).toContain('admin.users.show.no')
    expect(account).toContain('admin.users.neverLoggedIn')
    expect(wrapper.get('h1').text()).toBe('ada@example.test')
  })

  test('rend la sécurité : 2FA, sessions, SSO, admin plateforme', () => {
    const security = mountShow().get('[data-testid="admin-user-security"]').text()
    expect(security).toContain('admin.users.show.enabled')
    expect(security).toContain('2')
    expect(security).toContain('datetime:2026-12-11T18:00')
    expect(security).toContain('admin.users.show.providers.google')
    expect(security).toContain('admin.users.show.ssoLinkedAt(date:2026-10-03)')
    expect(security).toContain('admin.users.show.platformAdminHint')

    const bare = mountShow({
      twoFactorEnabled: false,
      ssoIdentities: [],
      sessions: { active: 0, lastSeenAt: null },
      isPlatformAdmin: true,
    })
    const text = bare.get('[data-testid="admin-user-security"]').text()
    expect(text).toContain('admin.users.show.disabled')
    expect(text).toContain('admin.users.show.noSsoIdentities')
    expect(bare.get('[data-testid="admin-user-platform-admin"]').text()).toBe(
      'admin.users.show.yes'
    )
  })

  test('les organisations renvoient vers leur fiche, avec le rôle', () => {
    const memberships = mountShow().get('[data-testid="admin-user-memberships"]')
    const link = memberships.get('a')
    expect(link.attributes('data-route')).toBe('admin.organizations.show')
    expect(JSON.parse(link.attributes('data-params') ?? '{}')).toEqual({ id: 7 })
    expect(memberships.text()).toContain('settings.members.roles.mechanic')
    expect(memberships.text()).toContain('settings.billing.planName.pro')

    expect(mountShow({ memberships: [] }).text()).toContain('admin.users.show.noMemberships')
  })

  test('alerte d’anonymisation, sinon de suppression programmée', () => {
    expect(mountShow().find('[role="alert"], [data-testid$="-alert"]').exists()).toBe(false)

    const pending = mountShow({
      deletionRequestedAt: '2026-12-10T00:00:00.000Z',
      deletionScheduledFor: '2026-12-24T00:00:00.000Z',
    })
    expect(pending.get('[data-testid="admin-user-deletion-alert"]').text()).toBe(
      'admin.users.show.deletionScheduled(date:2026-12-10,date:2026-12-24)'
    )

    const anonymized = mountShow({
      deletionRequestedAt: '2026-12-10T00:00:00.000Z',
      anonymizedAt: '2026-12-15T00:00:00.000Z',
    })
    expect(anonymized.get('[data-testid="admin-user-anonymized-alert"]').text()).toContain(
      'date:2026-12-15'
    )
    expect(anonymized.find('[data-testid="admin-user-deletion-alert"]').exists()).toBe(false)
  })

  test('compte suspendu : badge et alerte datée', () => {
    expect(mountShow().find('[data-testid="admin-user-suspended-badge"]').exists()).toBe(false)

    const suspended = mountShow({ suspendedAt: '2026-12-16T00:00:00.000Z' })
    expect(suspended.get('[data-testid="admin-user-suspended-badge"]').text()).toBe(
      'admin.users.badges.suspended'
    )
    expect(suspended.get('[data-testid="admin-user-suspended-alert"]').text()).toContain(
      'admin.users.show.suspended(date:2026-12-16)'
    )
  })
})

describe('admin/users/show — actions de support (#1135)', () => {
  const base: AdminUserDetail = {
    id: 12,
    fullName: 'Ada Lovelace',
    email: 'ada@example.test',
    locale: 'fr',
    emailVerifiedAt: null,
    twoFactorEnabled: false,
    isPlatformAdmin: false,
    createdAt: '2026-10-01T00:00:00.000Z',
    lastLoginAt: null,
    deletionRequestedAt: null,
    deletionScheduledFor: null,
    deletionBlockedBy: [],
    anonymizedAt: null,
    suspendedAt: null,
    memberships: [],
    ssoIdentities: [],
    sessions: { active: 0, lastSeenAt: null },
  }

  function mountShow(over: Partial<AdminUserDetail> = {}) {
    return mount(UserShow, { props: { user: { ...base, ...over } }, attachTo: document.body })
  }

  /** Confirme la modale ouverte : son bouton porte le libellé `confirm` de l'action. */
  async function confirm(action: string) {
    const label = `admin.users.support.actions.${action}.confirm`
    const button = [...document.body.querySelectorAll('button')].find(
      (el) => el.textContent?.trim() === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await Promise.resolve()
  }

  const cases: Array<[string, 'post' | 'delete', string, Partial<AdminUserDetail>]> = [
    ['revokeAccess', 'post', '/admin/users/12/revoke-access', {}],
    ['verificationEmail', 'post', '/admin/users/12/verification-email', {}],
    ['passwordReset', 'post', '/admin/users/12/password-reset', {}],
    ['suspend', 'post', '/admin/users/12/suspension', {}],
    ['unsuspend', 'delete', '/admin/users/12/suspension', { suspendedAt: '2026-12-16T00:00:00Z' }],
  ]

  for (const [action, method, url, over] of cases) {
    test(`${action} : rien avant la confirmation, puis ${method} ${url}`, async () => {
      const wrapper = mountShow(over)
      await wrapper.get(`[data-testid="admin-user-support-${action}"]`).trigger('click')

      expect(mutations.calls).toEqual([])
      expect(document.body.textContent).toContain(`admin.users.support.actions.${action}.message`)

      await confirm(action)
      expect(mutations.calls).toEqual([[method, url]])
      wrapper.unmount()
    })
  }

  test('suspendu : « Réactiver » remplace « Suspendre »', () => {
    const wrapper = mountShow({ suspendedAt: '2026-12-16T00:00:00Z' })
    expect(wrapper.find('[data-testid="admin-user-support-suspend"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-user-support-unsuspend"]').exists()).toBe(true)
  })

  test('adresse vérifiée, admin plateforme : boutons grisés et expliqués', () => {
    const wrapper = mountShow({
      emailVerifiedAt: '2026-10-01T00:00:00.000Z',
      isPlatformAdmin: true,
    })
    const support = wrapper.get('[data-testid="admin-user-support"]')
    expect(
      support.get('[data-testid="admin-user-support-verificationEmail"]').attributes('disabled')
    ).toBeDefined()
    expect(
      support.get('[data-testid="admin-user-support-suspend"]').attributes('disabled')
    ).toBeDefined()
    expect(support.text()).toContain('admin.users.support.emailVerifiedHint')
    expect(support.text()).toContain('admin.users.support.platformAdminHint')
  })

  test('compte anonymisé : aucune action', () => {
    const support = mountShow({ anonymizedAt: '2026-12-15T00:00:00.000Z' }).get(
      '[data-testid="admin-user-support"]'
    )
    expect(support.findAll('button')).toHaveLength(0)
    expect(support.text()).toContain('admin.users.support.anonymized')
  })
})
