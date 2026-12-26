import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { forms, formSpies, resetInertiaMock } from './helpers/inertia_mock'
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

/** Les deux formulaires qui postent sur `/simulator/lead`. */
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
