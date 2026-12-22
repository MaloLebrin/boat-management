import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import en from '../../resources/lang/en/nav.json'
import fr from '../../resources/lang/fr/nav.json'

type Locale = 'en' | 'fr'

// `useT` n'est pas simulé : on vérifie le texte réellement servi par `nav.json`.
const shared = vi.hoisted(() => ({ props: {} as Record<string, unknown>, url: '/' }))

vi.mock('@inertiajs/vue3', async () => {
  const actual = await vi.importActual<typeof import('@inertiajs/vue3')>('@inertiajs/vue3')
  return { ...actual, usePage: () => shared, router: { visit: vi.fn(), post: vi.fn() } }
})

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

import AppHeader from '../../inertia/components/layout/AppHeader.vue'
import AppHeaderMobileDrawer from '../../inertia/components/layout/AppHeaderMobileDrawer.vue'

function setLocale(locale: Locale) {
  const messages = Object.entries(locale === 'fr' ? fr : en)
    .filter(([, value]) => typeof value === 'string')
    .map(([key, value]) => [`nav.${key}`, value])
  shared.props = { locale, path: `/${locale}`, user: { id: 1 }, appT: Object.fromEntries(messages) }
}

describe.each([
  { locale: 'fr' as const, dashboard: 'Tableau de bord', otherLocale: 'EN' },
  { locale: 'en' as const, dashboard: 'Dashboard', otherLocale: 'FR' },
])('en-tête marketing connecté en $locale (#1194)', ({ locale, dashboard, otherLocale }) => {
  beforeEach(() => setLocale(locale))

  test('le header traduit le bouton du tableau de bord et propose l’autre langue', () => {
    const w = mount(AppHeader, { global: { stubs: { AppHeaderMobileDrawer: true } } })

    expect(w.get('a[href="/dashboard"]').text()).toBe(dashboard)
    expect(w.get('[data-testid="locale-switch"]').text()).toBe(otherLocale)
  })

  test('le drawer mobile traduit le bouton du tableau de bord et propose l’autre langue', () => {
    const w = mount(AppHeaderMobileDrawer, { props: { isOpen: true, locale, isAuthed: true } })

    expect(w.get('a[href="/dashboard"]').text()).toBe(dashboard)
    expect(w.get('[data-testid="locale-switch-drawer"]').text()).toBe(otherLocale)
  })
})
