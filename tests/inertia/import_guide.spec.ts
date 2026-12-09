import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

vi.mock('@inertiajs/vue3', () => ({
  Head: { template: '<span />' },
  usePage: () => ({ props: {}, url: '/settings/import/guide' }),
}))

const locale = ref('fr')
vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params && Object.keys(params).length > 0 ? `${key} ${JSON.stringify(params)}` : key,
    locale,
  }),
}))

import ImportGuideColumns from '../../inertia/components/settings/import_guide/ImportGuideColumns.vue'
import ImportGuidePage from '../../inertia/pages/settings/import_guide.vue'
import {
  BOAT_IMPORT_LIMITS,
  CLIENT_IMPORT_LIMITS,
  CONSENT_YES_TOKENS,
  CSV_IMPORT_MAX_ROWS,
} from '#shared/constants/csv_import'
import { CSV_IMPORT_HEADERS } from '#shared/types/csv'

const stubs = {
  SettingsShell: { template: '<div><slot /></div>' },
  BaseCard: { template: '<div><slot /></div>' },
  BaseButton: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}

/**
 * Guide d'import de flotte (#872) : ce qu'il annonce vient des constantes
 * appliquées par l'import, jamais d'un texte figé.
 */
describe('Guide d’import de flotte', () => {
  test('une ligne par colonne de bateau, le nom obligatoire avec ses bornes', () => {
    const wrapper = mount(ImportGuideColumns, { props: { type: 'boats' } })
    const rows = wrapper.findAll('tbody tr[data-testid^="column-"]')
    expect(rows).toHaveLength(CSV_IMPORT_HEADERS.boats.length)

    const name = wrapper.find('[data-testid="column-name"]')
    expect(name.text()).toContain('settings.importGuide.columns.yes')
    expect(name.text()).toContain(`"min":"${BOAT_IMPORT_LIMITS.nameMin}"`)
    expect(name.text()).toContain(`"max":"${BOAT_IMPORT_LIMITS.nameMax}"`)
    expect(name.text()).toContain('nom du bateau')

    const length = wrapper.find('[data-testid="column-length_m"]')
    expect(length.text()).toContain('settings.importGuide.columns.no')
    expect(length.text()).toContain(`"max":"${BOAT_IMPORT_LIMITS.lengthMaxM}"`)
  })

  test('les clients exigent prénom et nom, et l’exemple suit la langue', () => {
    locale.value = 'fr'
    const wrapper = mount(ImportGuideColumns, { props: { type: 'clients' } })
    expect(wrapper.find('[data-testid="column-first_name"]').text()).toContain(
      `"max":"${CLIENT_IMPORT_LIMITS.nameMax}"`
    )
    expect(wrapper.find('[data-testid="column-email"]').text()).toContain(
      'settings.importGuide.columns.no'
    )
    expect(wrapper.find('[data-testid="import-guide-example"]').text()).toContain('Prénom')
  })

  test('la page reprend les limites et les jetons de consentement partagés', () => {
    const wrapper = mount(ImportGuidePage, { props: { canOpenImport: true }, global: { stubs } })
    expect(wrapper.text()).toContain(`"rows":"${String(CSV_IMPORT_MAX_ROWS)}"`)
    expect(wrapper.find('[data-testid="import-guide-consent"]').text()).toContain(
      CONSENT_YES_TOKENS.join(', ')
    )
    expect(wrapper.find('[data-testid="import-guide-columns-boats"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="import-guide-columns-clients"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="import-guide-errors"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/settings/import"]').exists()).toBe(true)
  })

  test('les limites e-mail et téléphone sont affichées', () => {
    const wrapper = mount(ImportGuideColumns, { props: { type: 'clients' } })
    expect(wrapper.find('[data-testid="column-email"]').text()).toContain(
      `"max":"${CLIENT_IMPORT_LIMITS.emailMax}"`
    )
    expect(wrapper.find('[data-testid="column-phone"]').text()).toContain(
      `"max":"${CLIENT_IMPORT_LIMITS.phoneMax}"`
    )
  })

  test('sans accès à l’écran d’import, le guide n’y renvoie pas', () => {
    const wrapper = mount(ImportGuidePage, { props: { canOpenImport: false }, global: { stubs } })
    expect(wrapper.find('a[href="/settings/import"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="import-guide-columns-boats"]').exists()).toBe(true)
  })
})
