import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import type { OrganizationSsoSettings } from '../../shared/types/sso'

/**
 * SSO OIDC (#874) : boutons de `/login` et carte de réglages de `/settings/org`.
 */
vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    name: 'MockInertiaLink',
    props: { href: { type: String, required: false } },
    template: '<a data-inertia-link :href="href"><slot /></a>',
  },
  Form: {
    name: 'MockInertiaForm',
    props: {
      action: { type: Object, required: false },
      route: { type: String, required: false },
    },
    template:
      '<form :data-url="action?.url ?? route" :data-method="action?.method"><slot :processing="false" :errors="{}" /></form>',
  },
}))

import SsoButtons from '../../inertia/components/auth/SsoButtons.vue'
import SsoSettingsCard from '../../inertia/components/settings/org/SsoSettingsCard.vue'

describe('SsoButtons', () => {
  test('un bouton par fournisseur, en navigation pleine page vers la redirection', () => {
    const w = mountWithStubs(SsoButtons, {
      props: { providers: ['google', 'microsoft'] } as Record<string, unknown>,
    })

    const google = w.find('[data-testid="sso-google"]')
    expect(google.attributes('href')).toBe('/auth/sso/google/redirect')
    // Pas une visite Inertia : la route répond par un 302 vers l'IdP.
    expect(google.attributes('data-inertia-link')).toBeUndefined()
    expect(google.text()).toContain('auth.login.sso.google')
    expect(w.find('[data-testid="sso-microsoft"]').attributes('href')).toBe(
      '/auth/sso/microsoft/redirect'
    )
    w.unmount()
  })

  test('rien n’est rendu sans fournisseur configuré', () => {
    const w = mountWithStubs(SsoButtons, { props: { providers: [] } as Record<string, unknown> })
    expect(w.find('[data-testid="sso-buttons"]').exists()).toBe(false)
    w.unmount()
  })
})

describe('SsoSettingsCard', () => {
  const settings = (overrides: Partial<OrganizationSsoSettings> = {}): OrganizationSsoSettings => ({
    available: true,
    domain: 'port-exemple.fr',
    autoSignup: true,
    providers: ['google'],
    ...overrides,
  })

  test('un admin Entreprise obtient le formulaire', () => {
    const w = mountWithStubs(SsoSettingsCard, {
      props: { sso: settings(), canManage: true } as Record<string, unknown>,
    })

    const form = w.find('form')
    expect(form.attributes('data-url')).toBe('/settings/org/sso')
    expect(form.attributes('data-method')).toBe('put')
    expect(w.find('input[name="domain"]').exists()).toBe(true)
    expect(w.find('input[name="autoSignup"]').exists()).toBe(true)
    expect(w.find('[data-testid="sso-settings-providers"]').text()).toContain(
      'settings.org.sso.providers'
    )
    w.unmount()
  })

  test('reprend la valeur du serveur après enregistrement', async () => {
    const w = mountWithStubs(SsoSettingsCard, {
      props: { sso: settings({ autoSignup: true }), canManage: true } as Record<string, unknown>,
    })
    const checkbox = () => w.find('input[name="autoSignup"]').element as HTMLInputElement
    expect(checkbox().checked).toBe(true)

    await w.setProps({ sso: settings({ domain: null, autoSignup: false }) })

    expect(checkbox().checked).toBe(false)
    w.unmount()
  })

  test('hors Entreprise, la carte présente l’offre sans formulaire', () => {
    const w = mountWithStubs(SsoSettingsCard, {
      props: { sso: settings({ available: false }), canManage: true } as Record<string, unknown>,
    })

    expect(w.find('form').exists()).toBe(false)
    expect(w.find('[data-testid="sso-settings-unavailable"]').exists()).toBe(true)
    w.unmount()
  })

  test('les autres rôles lisent les réglages', () => {
    const w = mountWithStubs(SsoSettingsCard, {
      props: { sso: settings(), canManage: false } as Record<string, unknown>,
    })

    expect(w.find('form').exists()).toBe(false)
    expect(w.text()).toContain('port-exemple.fr')
    expect(w.text()).toContain('settings.org.sso.on')
    w.unmount()
  })
})
