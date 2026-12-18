import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'

/**
 * Suppression d'un compte depuis la fiche `/admin/users/:id` (#1139) : la
 * demande ne part qu'après ressaisie de l'e-mail du compte ; l'annulation,
 * après confirmation. Garde-fous grisés et expliqués.
 */

const mutations = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; data?: Record<string, unknown> }>,
}))

vi.mock('@inertiajs/vue3', () => ({
  router: {
    post: (url: string, data: Record<string, unknown>) =>
      mutations.calls.push({ method: 'post', url, data }),
    delete: (url: string) => mutations.calls.push({ method: 'delete', url }),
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

import AdminUserDeletion from '../../inertia/components/admin/users/AdminUserDeletion.vue'
import type { AdminUserDetail } from '../../shared/types/admin'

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

function mountDeletion(over: Partial<AdminUserDetail> = {}) {
  return mount(AdminUserDeletion, {
    props: { user: { ...base, ...over } },
    attachTo: document.body,
  })
}

function bodyButton(testId: string): HTMLButtonElement {
  const button = document.body.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)
  expect(button, testId).not.toBeNull()
  return button!
}

async function typeEmail(value: string) {
  const input = document.body.querySelector<HTMLInputElement>('#admin-user-deletion-email')
  expect(input).not.toBeNull()
  input!.value = value
  input!.dispatchEvent(new Event('input'))
  await nextTick()
}

beforeEach(() => {
  mutations.calls = []
  document.body.innerHTML = ''
})

describe('AdminUserDeletion', () => {
  test('demande : rien tant que l’e-mail ressaisi ne correspond pas', async () => {
    const wrapper = mountDeletion()
    expect(wrapper.text()).toContain('admin.users.deletion.intro(14)')

    await wrapper.get('[data-testid="admin-user-deletion-request"]').trigger('click')
    expect(document.body.textContent).toContain(
      'admin.users.deletion.request.message(14,ada@example.test)'
    )

    await typeEmail('autre@example.test')
    expect(bodyButton('admin-user-deletion-confirm').disabled).toBe(true)
    bodyButton('admin-user-deletion-confirm').click()
    expect(mutations.calls).toEqual([])

    await typeEmail('  ADA@example.test ')
    expect(bodyButton('admin-user-deletion-confirm').disabled).toBe(false)
    bodyButton('admin-user-deletion-confirm').click()
    expect(mutations.calls).toEqual([
      {
        method: 'post',
        url: '/admin/users/12/deletion',
        data: { confirmEmail: 'ADA@example.test' },
      },
    ])
    wrapper.unmount()
  })

  test('admin plateforme : bouton grisé et expliqué', () => {
    const wrapper = mountDeletion({ isPlatformAdmin: true })
    expect(
      wrapper.get('[data-testid="admin-user-deletion-request"]').attributes('disabled')
    ).toBeDefined()
    expect(wrapper.text()).toContain('admin.users.deletion.platformAdminHint')
  })

  test('seul admin d’organisations actives : alerte qui les nomme, bouton grisé', () => {
    const wrapper = mountDeletion({ deletionBlockedBy: ['Marina Bleue', 'Port Sud'] })
    expect(wrapper.get('[data-testid="admin-user-deletion-blocked"]').text()).toBe(
      'admin.users.deletion.blocked(Marina Bleue, Port Sud)'
    )
    expect(
      wrapper.get('[data-testid="admin-user-deletion-request"]').attributes('disabled')
    ).toBeDefined()
  })

  test('demande en cours : date d’effet, puis annulation confirmée', async () => {
    const wrapper = mountDeletion({
      deletionRequestedAt: '2026-12-10T00:00:00.000Z',
      deletionScheduledFor: '2026-12-24T00:00:00.000Z',
    })
    expect(wrapper.find('[data-testid="admin-user-deletion-request"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-user-deletion-pending"]').text()).toBe(
      'admin.users.deletion.pending(date:2026-12-24)'
    )

    await wrapper.get('[data-testid="admin-user-deletion-cancel"]').trigger('click')
    expect(mutations.calls).toEqual([])
    const confirm = [...document.body.querySelectorAll('button')].find(
      (el) => el.textContent?.trim() === 'admin.users.deletion.cancel.confirm'
    )
    confirm!.click()
    expect(mutations.calls).toEqual([{ method: 'delete', url: '/admin/users/12/deletion' }])
    wrapper.unmount()
  })
})
