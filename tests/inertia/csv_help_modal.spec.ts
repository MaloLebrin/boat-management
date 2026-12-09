import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import CsvHelpModal from '../../inertia/components/settings/CsvHelpModal.vue'

const locale = ref('en')
vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (k: string) => k, locale }),
}))

const BaseModal = { template: '<div><slot /></div>' }

function mountModal(type: 'maintenance' | 'expenses' | 'boats' | 'clients') {
  return mount(CsvHelpModal, {
    props: { open: true, type },
    global: { stubs: { BaseModal } },
  })
}

/**
 * Aide d'import (#872) : l'exemple des types de flotte vient du modèle `.xlsx`
 * de la langue courante, et l'étape 1 ne demande pas de bateau pour eux.
 */
describe('CsvHelpModal — types de flotte', () => {
  test('l’exemple des bateaux suit la langue : en-têtes EN, puis FR', async () => {
    locale.value = 'en'
    const en = mountModal('boats')
    expect(en.find('[data-testid="help-format-boats"] pre').text()).toContain(
      'name;manufacturer;model'
    )

    locale.value = 'fr'
    const fr = mountModal('boats')
    expect(fr.find('[data-testid="help-format-boats"] pre').text()).toContain('Nom;Marque;Modèle')
    locale.value = 'en'
  })

  test('les clients montrent le consentement RGPD dans l’exemple', () => {
    expect(mountModal('clients').find('pre').text()).toContain('gdpr_consent')
  })

  test('l’étape 1 ne demande pas de bateau pour la flotte, mais pour la maintenance', () => {
    expect(mountModal('boats').text()).toContain('settings.import.help.step1Fleet')
    expect(mountModal('clients').text()).toContain('settings.import.help.step1Fleet')

    const maintenance = mountModal('maintenance')
    expect(maintenance.text()).not.toContain('step1Fleet')
    expect(maintenance.text()).toContain('settings.import.help.step1')
  })
})
