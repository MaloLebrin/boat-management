import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import type { EmailUnsubscribeTarget } from '../../shared/types/notification'

/** Désinscription en un clic d'une famille, d'un rappel ou de tout (#888, #1317). */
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

import Unsubscribe from '../../inertia/pages/notifications/unsubscribe.vue'

const action = '/notifications/unsubscribe/token'

describe('notifications/unsubscribe', () => {
  test.each<[EmailUnsubscribeTarget, string]>([
    ['fleet', 'confirm'],
    ['deadlines', 'confirmDeadlines'],
    ['allEmails', 'confirmAll'],
  ])('asks first for %s, on the signed URL', (target, key) => {
    const w = mountWithStubs(Unsubscribe, { props: { target, action, done: false } })
    expect(w.text()).toContain(`notifications.unsubscribe.${key}`)
    expect(w.find('form').attributes('data-url')).toBe(action)
    expect(w.find('form').attributes('data-method')).toBe('post')
    expect(w.find('[data-testid="unsubscribe-done"]').exists()).toBe(false)
    w.unmount()
  })

  test('once done, confirms and drops the form', () => {
    const w = mountWithStubs(Unsubscribe, { props: { target: 'deadlines', action, done: true } })
    expect(w.find('[data-testid="unsubscribe-done"]').text()).toContain(
      'notifications.unsubscribe.doneDeadlines'
    )
    expect(w.find('form').exists()).toBe(false)
    w.unmount()
  })
})
