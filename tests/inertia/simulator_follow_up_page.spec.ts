import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'

/** Confirmation et désinscription des relances du simulateur (#1314). */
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

import SimulatorFollowUp from '../../inertia/pages/marketing/simulator_follow_up.vue'

const action = '/fr/simulator/unsubscribe/token'

describe('marketing/simulator_follow_up', () => {
  test('asks first: the button posts on the signed URL', () => {
    const w = mountWithStubs(SimulatorFollowUp, {
      props: { intent: 'unsubscribe', action, done: false },
    })
    expect(w.text()).toContain('simulator.unsubscribe_confirm')
    const form = w.find('form')
    expect(form.attributes('data-url')).toBe(action)
    expect(form.attributes('data-method')).toBe('post')
    expect(w.find('[data-testid="simulator-follow-up-done"]').exists()).toBe(false)
    w.unmount()
  })

  test('asks to confirm the follow-ups with its own texts', () => {
    const w = mountWithStubs(SimulatorFollowUp, {
      props: { intent: 'confirm', action, done: false },
    })
    expect(w.text()).toContain('simulator.follow_up_confirm_ask')
    expect(w.text()).toContain('simulator.follow_up_confirm_submit')
    expect(w.text()).not.toContain('simulator.unsubscribe')
    w.unmount()
  })

  test('once done, confirms and drops the form', () => {
    const w = mountWithStubs(SimulatorFollowUp, {
      props: { intent: 'unsubscribe', action, done: true },
    })
    expect(w.find('[data-testid="simulator-follow-up-done"]').text()).toBe(
      'simulator.unsubscribe_done'
    )
    expect(w.find('form').exists()).toBe(false)
    w.unmount()
  })
})
