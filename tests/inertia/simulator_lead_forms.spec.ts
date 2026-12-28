import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { forms, formSpies, resetInertiaMock, routerSpies } from './helpers/inertia_mock'
import { computeSimulatorCosts } from '../../shared/simulator_costs'
import { SIMULATOR_WINTERING_ZONES } from '../../shared/types/simulator'
import type { SimulatorBoatInput } from '../../shared/types/simulator'

vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

vi.mock('~/components/base/BaseModal.vue', () => ({
  default: { template: '<div><slot /></div>' },
}))

vi.mock('~/components/base/UpgradePlanModal.vue', () => ({
  default: { template: '<div />' },
}))

import SimulatorCtaCard from '../../inertia/components/marketing/simulator/SimulatorCtaCard.vue'
import SimulatorExitIntentModal from '../../inertia/components/marketing/simulator/SimulatorExitIntentModal.vue'

const baseInput: SimulatorBoatInput = {
  boatType: 'sailboat',
  lengthM: 8.5,
  yearBuilt: 2010,
  navigationCategory: 'B',
  hasDedicatedEngine: true,
  hullWear: 'good',
  engineWear: 'worn',
  safetyWear: 'new',
  riggingWear: 'to_replace',
}

/** Les deux écrans qui postent sur `/simulator/lead`. */
const leadForms = [
  {
    name: 'SimulatorCtaCard',
    render: (input: SimulatorBoatInput) =>
      mount(SimulatorCtaCard, {
        props: {
          input,
          breakdown: computeSimulatorCosts(input),
          isAuthenticated: false,
          canAddBoat: true,
        },
      }),
  },
  {
    name: 'SimulatorExitIntentModal',
    render: (input: SimulatorBoatInput) =>
      mount(SimulatorExitIntentModal, {
        props: { input, breakdown: computeSimulatorCosts(input), open: true },
      }),
  },
]

/**
 * Le rapport par e-mail est recalculé depuis le lead : un choix absent du
 * formulaire y est remplacé par une valeur par défaut (#1277).
 */
describe.each(leadForms)('$name — données du lead (#1277)', ({ render }) => {
  beforeEach(() => resetInertiaMock({ locale: 'fr' }))

  test.each(SIMULATOR_WINTERING_ZONES)('envoie l’hivernage « %s »', async (winteringZone) => {
    const wrapper = render({ ...baseInput, winteringZone })
    await wrapper.find('form').trigger('submit')

    expect(formSpies.post).toHaveBeenCalledWith('/simulator/lead', expect.anything())
    expect(forms.at(-1)!.transformed()).toMatchObject({ winteringZone })
  })

  test('envoie tous les choix qui entrent dans le calcul', async () => {
    const wrapper = render({ ...baseInput, winteringZone: 'sea' })
    await wrapper.find('form').trigger('submit')

    expect(forms.at(-1)!.transformed()).toMatchObject({
      boatType: 'sailboat',
      lengthM: 8.5,
      hullWear: 'good',
      engineWear: 'worn',
      safetyWear: 'new',
      riggingWear: 'to_replace',
      winteringZone: 'sea',
    })
  })
})

/** Accord pour les relances, distinct de l'envoi du rapport (#1314). */
describe.each(leadForms)('$name — accord pour les relances (#1314)', ({ render }) => {
  beforeEach(() => resetInertiaMock({ locale: 'fr' }))

  test('la case n’est pas cochée, et le rapport part sans elle', async () => {
    const wrapper = render(baseInput)
    const box = wrapper.find<HTMLInputElement>('input[name="followUpConsent"]')
    expect(box.element.checked).toBe(false)

    await wrapper.find('form').trigger('submit')
    expect(forms.at(-1)!.transformed()).toMatchObject({
      followUpConsent: false,
      yearBuilt: 2010,
      navigationCategory: 'B',
    })
  })

  test('cochée, elle part avec le formulaire', async () => {
    const wrapper = render(baseInput)
    await wrapper.find('input[name="followUpConsent"]').setValue(true)
    await wrapper.find('form').trigger('submit')
    expect(forms.at(-1)!.transformed()).toMatchObject({ followUpConsent: true })

    // Une fois envoyé, on rappelle que la case ne suffit pas.
    await wrapper.setProps({ emailSubmitted: true })
    expect(wrapper.find('[role="status"]').text()).toContain('simulator.cta_email_success_confirm')
  })
})

describe.each(leadForms)('$name — incitation au compte (#1312)', ({ render }) => {
  beforeEach(() => resetInertiaMock({ locale: 'fr' }))

  test('« Créer mon compte » passe le bateau simulé à l’inscription', async () => {
    const wrapper = render(baseInput)
    const button = wrapper.findAll('button').find((b) => b.text() === 'simulator.cta_button')
    await button!.trigger('click')

    expect(routerSpies.post).toHaveBeenCalledWith(
      '/simulator/session',
      baseInput,
      expect.anything()
    )
  })

  test('un envoi réussi remonte à la page et remplace le formulaire', async () => {
    const wrapper = render(baseInput)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('update:emailSubmitted')).toBeUndefined()

    formSpies.post.mock.calls.at(-1)![1].onSuccess()
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('update:emailSubmitted')).toEqual([[true]])
    await wrapper.setProps({ emailSubmitted: true })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[role="status"]').text()).toBe('simulator.cta_email_success')
  })
})

describe('SimulatorCtaCard — avantages du compte (#1312)', () => {
  const card = (isAuthenticated: boolean) =>
    mount(SimulatorCtaCard, {
      props: {
        input: baseInput,
        breakdown: computeSimulatorCosts(baseInput),
        isAuthenticated,
        canAddBoat: true,
      },
    })

  beforeEach(() => resetInertiaMock({ locale: 'fr' }))

  test('un visiteur voit les trois avantages', () => {
    expect(card(false).findAll('[data-testid="account-benefits"] li')).toHaveLength(3)
  })

  test('un utilisateur connecté ne les voit pas, ni le formulaire e-mail', () => {
    const wrapper = card(true)
    expect(wrapper.find('[data-testid="account-benefits"]').exists()).toBe(false)
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
