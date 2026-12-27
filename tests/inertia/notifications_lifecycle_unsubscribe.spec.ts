import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'

/** Désinscription des conseils et relances (#1318). */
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

import LifecycleUnsubscribe from '../../inertia/pages/notifications/lifecycle_unsubscribe.vue'

const action = '/emails/lifecycle/unsubscribe/token'

describe('notifications/lifecycle_unsubscribe', () => {
  test('asks first: the button posts on the signed URL', () => {
    const w = mountWithStubs(LifecycleUnsubscribe, { props: { action, done: false } })
    expect(w.text()).toContain('notifications.lifecycleUnsubscribe.confirm')
    const form = w.find('form')
    expect(form.attributes('data-url')).toBe(action)
    expect(form.attributes('data-method')).toBe('post')
    expect(w.find('[data-testid="lifecycle-unsubscribe-done"]').exists()).toBe(false)
    w.unmount()
  })

  test('once done, confirms and drops the form', () => {
    const w = mountWithStubs(LifecycleUnsubscribe, { props: { action, done: true } })
    expect(w.find('[data-testid="lifecycle-unsubscribe-done"]').text()).toBe(
      'notifications.lifecycleUnsubscribe.done'
    )
    expect(w.find('form').exists()).toBe(false)
    expect(w.find('a').attributes('href')).toBe('/settings/notifications')
    w.unmount()
  })
})
