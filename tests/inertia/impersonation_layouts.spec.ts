import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { locale: 'fr', path: '/', organization: null } }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a><slot /></a>' },
}))

vi.mock('vue-sonner', () => ({ Toaster: { template: '<div />' } }))

vi.mock('~/composables/use_flash_toasts', () => ({ useFlashToasts: () => ({}) }))

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (k: string) => k, locale: { value: 'fr' } }),
}))

vi.mock('~/components/layout/AppHeader.vue', () => ({
  default: { template: '<header />' },
}))

vi.mock('~/components/layout/ImpersonationBanner.vue', () => ({
  default: { template: '<div data-testid="impersonation-banner-slot" />' },
}))

import AuthLayout from '../../inertia/layouts/auth.vue'
import BookingLayout from '../../inertia/layouts/booking.vue'
import PublicLayout from '../../inertia/layouts/public.vue'

/**
 * Impersonation en lecture seule (#1141) : le bandeau suit l'admin hors de la
 * coquille de l'app — pages en layout `auth` (`/pay/:token`, invitation…),
 * `public` (marketing) et `booking` (réservation publique). Le layout `error`
 * reprend `default.vue` pour un compte connecté, qui porte déjà le bandeau.
 */
describe.each([
  ['auth', AuthLayout],
  ['public', PublicLayout],
  ['booking', BookingLayout],
])('layout %s', (_name, layout) => {
  test('monte le bandeau d’impersonation au-dessus du contenu', () => {
    const wrapper = mount(layout, { slots: { default: '<p data-testid="content" />' } })

    const banner = wrapper.find('[data-testid="impersonation-banner-slot"]')
    expect(banner.exists()).toBe(true)
    const html = wrapper.html()
    expect(html.indexOf('impersonation-banner-slot')).toBeLessThan(
      html.indexOf('data-testid="content"')
    )
  })
})
