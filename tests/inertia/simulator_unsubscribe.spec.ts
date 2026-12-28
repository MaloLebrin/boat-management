import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'

/** Désinscription des relances du simulateur (#1314). */
vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

vi.mock('@adonisjs/inertia/vue', () => ({
  Form: {
    props: ['action'],
    template:
      '<form :data-url="action.url" :data-method="action.method"><slot :processing="false" /></form>',
  },
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

import SimulatorUnsubscribe from '../../inertia/pages/marketing/simulator_unsubscribe.vue'

const action = '/fr/simulator/unsubscribe/token'

describe('marketing/simulator_unsubscribe', () => {
  test('asks first: the button posts on the signed URL', () => {
    const w = mountWithStubs(SimulatorUnsubscribe, { props: { action, done: false } })
    expect(w.text()).toContain('simulator.unsubscribe_confirm')
    const form = w.find('form')
    expect(form.attributes('data-url')).toBe(action)
    expect(form.attributes('data-method')).toBe('post')
    expect(w.find('[data-testid="simulator-unsubscribe-done"]').exists()).toBe(false)
    w.unmount()
  })

  test('once done, confirms and drops the form', () => {
    const w = mountWithStubs(SimulatorUnsubscribe, { props: { action, done: true } })
    expect(w.find('[data-testid="simulator-unsubscribe-done"]').text()).toBe(
      'simulator.unsubscribe_done'
    )
    expect(w.find('form').exists()).toBe(false)
    w.unmount()
  })
})
