import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'

/**
 * #1170 — sur `/admin/*`, la sidebar desktop et le tiroir mobile remplacent la
 * navigation métier par les rubriques du back-office, et leur pied ne garde
 * qu'un lien de retour à l'application.
 */

const mockProps = vi.hoisted(() => ({
  value: { path: '/dashboard', isPlatformAdmin: true } as Record<string, unknown>,
}))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({
    get url() {
      return mockProps.value.path
    },
    get props() {
      return mockProps.value
    },
  }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template: '<a data-inertia-link :data-route="route"><slot /></a>',
    props: ['href', 'route'],
  },
  Form: { template: '<form><slot /></form>' },
}))

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (k: string) => k }) }))

vi.mock('~/composables/use_nav_sections', () => ({
  useNavSections: () => ({
    navSections: ref([
      {
        label: 'nav.sections.fleet',
        items: [{ name: 'nav.boats', path: '/boats', route: null, icon: 'boat' }],
      },
    ]),
    settingsItem: ref({ name: 'nav.settings', path: '/settings', route: null, icon: 'gear' }),
  }),
}))

vi.mock('~/composables/use_pwa_install', () => ({
  usePwaInstall: () => ({ canInstall: ref(false), promptInstall: vi.fn() }),
}))

import AsideMenu from '../../inertia/components/layout/AsideMenu.vue'
import MobileSidebarDrawer from '../../inertia/components/layout/MobileSidebarDrawer.vue'

const stubs = {
  AssistantEntryButton: { template: '<button data-testid="assistant-entry" />' },
  NotificationBell: true,
  Logo: true,
  NavIcon: true,
  NavScrollArea: { template: '<nav><slot /></nav>' },
}

const menus = [
  { name: 'AsideMenu', mountMenu: () => mount(AsideMenu, { global: { stubs } }) },
  {
    name: 'MobileSidebarDrawer',
    mountMenu: () => mount(MobileSidebarDrawer, { props: { open: true }, global: { stubs } }),
  },
]

describe.each(menus)('$name (#1170)', ({ mountMenu }) => {
  test('sur /admin : rubriques du back-office, un seul lien de retour au pied', () => {
    mockProps.value = { path: '/admin/users/42', isPlatformAdmin: true }
    const wrapper = mountMenu()

    expect(wrapper.find('[data-testid="admin-nav"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('nav.boats')
    expect(wrapper.get('[data-testid="admin-back-to-app"]').attributes('data-route')).toBe(
      'dashboard'
    )
    expect(wrapper.find('[data-testid="assistant-entry"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="platform-admin-nav"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('nav.settings')
    // La déconnexion reste
    expect(wrapper.text()).toContain('nav.logout')
  })

  test('hors /admin : navigation métier, pied habituel', () => {
    mockProps.value = { path: '/dashboard', isPlatformAdmin: true }
    const wrapper = mountMenu()

    expect(wrapper.find('[data-testid="admin-nav"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-back-to-app"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('nav.boats')
    expect(wrapper.text()).toContain('nav.settings')
    expect(wrapper.find('[data-testid="platform-admin-nav"]').exists()).toBe(true)
  })

  test('un visiteur non admin plateforme ne voit jamais les rubriques, même sur /admin', () => {
    mockProps.value = { path: '/admin' }
    const wrapper = mountMenu()

    expect(wrapper.find('[data-testid="admin-nav"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('nav.boats')
  })
})

describe('MobileSidebarDrawer — fermeture (#1170)', () => {
  test('choisir une rubrique ou le lien de retour ferme le tiroir', async () => {
    mockProps.value = { path: '/admin', isPlatformAdmin: true }
    const wrapper = mount(MobileSidebarDrawer, { props: { open: true }, global: { stubs } })

    await wrapper.get('[data-testid="admin-nav"] a').trigger('click')
    await wrapper.get('[data-testid="admin-back-to-app"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(2)
  })
})
