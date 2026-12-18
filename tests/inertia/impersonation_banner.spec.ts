import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { reactive } from 'vue'

const { router } = vi.hoisted(() => ({ router: { delete: vi.fn(), reload: vi.fn() } }))
const page = reactive<{ props: Record<string, unknown> }>({ props: {} })

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => page,
  router,
}))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, values?: Record<string, string>) =>
      values ? `${k}(${JSON.stringify(values)})` : k,
    locale: { value: 'fr' },
  }),
}))

import ImpersonationBanner from '../../inertia/components/layout/ImpersonationBanner.vue'

const stubs = {
  BaseButton: {
    emits: ['click'],
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
  },
}

/** Bandeau permanent de l'impersonation en lecture seule (#1141). */
describe('ImpersonationBanner', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-18T10:00:00.000Z'))
    router.delete.mockClear()
    router.reload.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('absent hors impersonation', () => {
    page.props = {}
    const wrapper = mount(ImpersonationBanner, { global: { stubs } })
    expect(wrapper.find('[data-testid="impersonation-banner"]').exists()).toBe(false)
  })

  test('affiche le compte consulté et le temps restant', async () => {
    page.props = {
      impersonation: {
        userEmail: 'cible@example.com',
        userFullName: 'Camille Cible',
        expiresAt: '2026-12-18T10:29:05.000Z',
      },
    }
    const wrapper = mount(ImpersonationBanner, { global: { stubs } })
    await flushPromises()

    const banner = wrapper.get('[data-testid="impersonation-banner"]')
    expect(banner.attributes('role')).toBe('status')
    expect(banner.text()).toContain('common.impersonation.text')
    expect(banner.text()).toContain('Camille Cible (cible@example.com)')
    expect(banner.text()).toContain('29:05')

    vi.advanceTimersByTime(5000)
    await flushPromises()
    expect(wrapper.text()).toContain('29:00')
  })

  test('le bouton de sortie appelle DELETE /admin/impersonation', async () => {
    page.props = {
      impersonation: {
        userEmail: 'cible@example.com',
        userFullName: null,
        expiresAt: '2026-12-18T10:30:00.000Z',
      },
    }
    const wrapper = mount(ImpersonationBanner, { global: { stubs } })

    expect(wrapper.text()).toContain('cible@example.com')
    await wrapper.get('[data-testid="impersonation-exit"]').trigger('click')
    expect(router.delete).toHaveBeenCalledWith('/admin/impersonation')
  })

  test('à l’échéance, recharge pour rendre la session admin, sans s’emballer', async () => {
    page.props = {
      impersonation: {
        userEmail: 'cible@example.com',
        userFullName: null,
        expiresAt: '2026-12-18T10:00:02.000Z',
      },
    }
    mount(ImpersonationBanner, { global: { stubs } })
    expect(router.reload).not.toHaveBeenCalled()

    vi.advanceTimersByTime(5000)
    expect(router.reload).toHaveBeenCalledTimes(1)

    // Horloge du navigateur en avance : le serveur a rendu la même page. Pas de
    // rafale de rechargements, mais un nouvel essai après le délai.
    vi.advanceTimersByTime(10_000)
    expect(router.reload).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5000)
    expect(router.reload).toHaveBeenCalledTimes(2)
  })
})
