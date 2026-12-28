import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import { routerSpies } from './helpers/inertia_mock'
import { computeSimulatorCosts } from '../../shared/simulator_costs'
import type { SimulatorBoatInput } from '../../shared/types/simulator'

/** Le bateau d'un e-mail du simulateur, proposé à un compte existant (#1314). */
vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

vi.mock('~/components/base/UpgradePlanModal.vue', () => ({
  default: { props: ['open'], template: '<div v-if="open" data-testid="upgrade" />' },
}))

import SimulatorAddBoat from '../../inertia/pages/marketing/simulator_add_boat.vue'

const input: SimulatorBoatInput = {
  boatType: 'motorboat',
  lengthM: 8.5,
  yearBuilt: 2015,
  navigationCategory: 'C',
  hasDedicatedEngine: true,
  hullWear: 'good',
  engineWear: 'good',
  safetyWear: 'good',
  riggingWear: null,
}

const render = (canAddBoat: boolean) =>
  mountWithStubs(SimulatorAddBoat, {
    locale: 'fr',
    props: { input, breakdown: computeSimulatorCosts(input), canAddBoat },
  })

const click = (w: ReturnType<typeof render>, key: string) =>
  w
    .findAll('button')
    .find((button) => button.text() === key)!
    .trigger('click')

describe('marketing/simulator_add_boat', () => {
  test('adds the boat on click only', async () => {
    const w = render(true)
    expect(routerSpies.post).not.toHaveBeenCalled()
    await click(w, 'simulator.cta_add_boat_button')
    expect(routerSpies.post).toHaveBeenCalledWith('/boats/from-simulator', input, expect.anything())
    w.unmount()
  })

  test('offers an upgrade when the plan is full', async () => {
    const w = render(false)
    await click(w, 'simulator.cta_add_boat_button')
    expect(routerSpies.post).not.toHaveBeenCalled()
    expect(w.find('[data-testid="upgrade"]').exists()).toBe(true)
    w.unmount()
  })

  test('restarting leads back to the simulator', async () => {
    const w = render(true)
    await click(w, 'simulator.recalculate')
    expect(routerSpies.visit).toHaveBeenCalledWith('/fr/simulateur-cout-entretien')
    w.unmount()
  })
})
