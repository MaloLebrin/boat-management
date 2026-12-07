import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import SettingsBrandingTab from '../../inertia/components/settings/tabs/SettingsBrandingTab.vue'
import type { BrandingConfig } from '../../shared/types/branding'

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (key: string) => key }),
}))
vi.mock('@inertiajs/vue3', () => ({
  router: { post: vi.fn(), delete: vi.fn() },
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Form: { template: '<form><slot :errors="{}" :processing="false" /></form>' },
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

const branding: BrandingConfig = {
  logoUrl: null,
  logoPublicId: null,
  appName: null,
  primaryColor: null,
  secondaryColor: null,
}

/**
 * #959 — le champ « logo » n'a pas d'input visible (le `<input type="file">`
 * est masqué) : c'est le bouton qui ouvre le sélecteur qui reçoit le focus,
 * donc lui qui doit citer le texte d'aide.
 */
test("le bouton d'envoi du logo est décrit par le texte d'aide du champ", () => {
  const w = mount(SettingsBrandingTab, { props: { branding } })
  const describedBy = w.get('[data-testid="branding-logo-upload"]').attributes('aria-describedby')
  expect(describedBy).toBeTruthy()
  expect(w.get(`[id="${describedBy}"]`).text()).toBe('settings.branding.logoHint')
})
