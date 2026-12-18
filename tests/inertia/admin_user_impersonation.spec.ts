import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { AdminUserDetail } from '#shared/types/admin'

const { router } = vi.hoisted(() => ({ router: { post: vi.fn() } }))

vi.mock('@inertiajs/vue3', () => ({ router }))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (k: string) => k, locale: { value: 'fr' } }),
}))

import AdminUserImpersonation from '../../inertia/components/admin/users/AdminUserImpersonation.vue'

const user: AdminUserDetail = {
  id: 42,
  fullName: 'Camille Cible',
  email: 'cible@example.com',
  locale: 'fr',
  emailVerifiedAt: '2026-01-01T00:00:00.000Z',
  twoFactorEnabled: false,
  isPlatformAdmin: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  lastLoginAt: null,
  deletionRequestedAt: null,
  anonymizedAt: null,
  suspendedAt: null,
  memberships: [],
  ssoIdentities: [],
  sessions: { active: 0, lastSeenAt: null },
}

const stubs = {
  BaseCard: { template: '<section><slot name="header" /><slot /></section>' },
  BaseButton: {
    props: ['disabled'],
    emits: ['click'],
    template:
      '<button v-bind="$attrs" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
  BaseConfirmModal: {
    props: ['open'],
    emits: ['confirm', 'update:open'],
    template: '<div v-if="open" data-testid="confirm" @click="$emit(\'confirm\')" />',
  },
}

/** Carte « Voir l'app comme cet utilisateur », fiche admin (#1141). */
describe('AdminUserImpersonation', () => {
  beforeEach(() => router.post.mockClear())

  test('confirme puis démarre l’impersonation par un POST', async () => {
    const wrapper = mount(AdminUserImpersonation, { props: { user }, global: { stubs } })

    await wrapper.get('[data-testid="admin-user-impersonation-start"]').trigger('click')
    expect(router.post).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="confirm"]').trigger('click')
    expect(router.post).toHaveBeenCalledWith('/admin/users/42/impersonation')
  })

  test.each([
    ['anonymized', { anonymizedAt: '2026-02-01T00:00:00.000Z' }],
    ['suspended', { suspendedAt: '2026-02-01T00:00:00.000Z' }],
    ['platformAdmin', { isPlatformAdmin: true }],
  ] as const)('grisé avec une explication : %s', (reason, overrides) => {
    const wrapper = mount(AdminUserImpersonation, {
      props: { user: { ...user, ...overrides } },
      global: { stubs },
    })
    const button = wrapper.get('[data-testid="admin-user-impersonation-start"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain(`admin.users.impersonation.unavailable.${reason}`)
  })
})
