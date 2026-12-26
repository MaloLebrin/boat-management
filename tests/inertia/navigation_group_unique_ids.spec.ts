import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { h, nextTick, reactive, type Component } from 'vue'

/**
 * #1280 — sur la fiche bateau, la carte de la sortie en cours reste affichée
 * au-dessus des onglets Journal et Carburant. Ses formulaires posaient les mêmes
 * `id` fixes que ceux de l'onglet : un libellé de l'onglet visait le champ de la
 * carte. On monte ici la carte et l'onglet ensemble, comme `boats/show.vue`.
 */

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (key: string) => key, locale: { value: 'en' } }),
}))
vi.mock('~/composables/use_network_status', () => ({
  useNetworkStatus: () => ({ isOnline: { value: true } }),
}))
vi.mock('~/composables/use_offline_queue', () => ({
  useOfflineQueue: () => ({ pendingActions: { value: [] }, enqueue: vi.fn() }),
}))
vi.mock('@inertiajs/vue3', () => ({
  router: { delete: vi.fn(), patch: vi.fn(), post: vi.fn(), on: () => () => {} },
  useForm: (initial: Record<string, unknown>) =>
    reactive({ ...initial, errors: {}, processing: false }),
  usePage: () => ({ props: { appT: {}, locale: 'en', errors: {}, organizationCurrency: 'EUR' } }),
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a><slot /></a>' },
  Form: { template: '<form><slot :errors="{}" :processing="false" /></form>' },
}))

import NavigationActiveCard from '../../inertia/components/boats/show/tabs/NavigationActiveCard.vue'
import BoatShowTabFuelLogs from '../../inertia/components/boats/show/tabs/BoatShowTabFuelLogs.vue'
import BoatShowTabNavigationLogs from '../../inertia/components/boats/show/tabs/BoatShowTabNavigationLogs.vue'
import NavigationLogForm from '../../inertia/components/boats/show/tabs/NavigationLogForm.vue'

const boat = { id: 7, engines: [] }
const log = {
  id: 5,
  boatId: 7,
  status: 'in_progress',
  departedAt: '2026-06-24T08:00:00.000Z',
  arrivedAt: null,
  departurePortId: null,
  departurePortName: 'Brest',
  arrivalPortId: null,
  arrivalPortName: null,
  distanceNm: null,
  engineHoursStart: null,
  engineHoursEnd: null,
  fuelConsumedLiters: null,
  windForceBeaufort: 3,
  seaState: null,
  crewCount: 2,
  notes: null,
  entriesCount: 0,
  updatedAt: '2026-06-24T10:05:00.000Z',
  crew: [],
}

const logsTab = {
  boat,
  navigationLogs: [log],
  portOptions: [],
  crewMemberOptions: [],
  canCreate: true,
  canUpdate: true,
  canDelete: true,
}
const fuelTab = { boat, fuelLogs: [], canManage: true, canDelete: true }

let wrapper: VueWrapper | undefined

/** La carte, puis le contenu de l'onglet ; chaque bouton nommé est cliqué dans sa moitié. */
async function showTogether(
  cardButton: string,
  tab: Component,
  tabProps: object,
  tabButton?: string
) {
  wrapper = mount(
    {
      render: () => [
        h('header', [
          h(NavigationActiveCard as Component, {
            boat,
            log,
            portOptions: [],
            canUpdate: true,
            canCreateFuelLogs: true,
          }),
        ]),
        h('section', [h(tab, tabProps)]),
      ],
    },
    { attachTo: document.body }
  )
  const click = (half: string, text: string) =>
    wrapper!
      .findAll(`${half} button`)
      .find((button) => button.text() === text)!
      .trigger('click')
  await click('header', cardButton)
  if (tabButton) await click('section', tabButton)
  await nextTick()
  return Array.from(document.querySelectorAll('form'))
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

describe('carte de la sortie en cours au-dessus des onglets (#1280)', () => {
  test.each<[string, string, Component, object, string | undefined]>([
    [
      'clôture · clôture du journal',
      'navigation_logs.active.closeBtn',
      BoatShowTabNavigationLogs,
      logsTab,
      'navigation_logs.close',
    ],
    [
      'mise à jour · clôture du journal',
      'navigation_logs.active.updateBtn',
      BoatShowTabNavigationLogs,
      logsTab,
      'navigation_logs.close',
    ],
    [
      'plein rapide · nouveau plein',
      'navigation_logs.active.fuelBtn',
      BoatShowTabFuelLogs,
      fuelTab,
      'fuel_logs.add',
    ],
    // Formulaire resté ouvert alors qu'une sortie démarre sur un autre appareil.
    [
      'mise à jour · nouvelle sortie',
      'navigation_logs.active.updateBtn',
      NavigationLogForm,
      { boatId: 7, portOptions: [] },
      undefined,
    ],
  ])('%s', async (_label, cardButton, tab, tabProps, tabButton) => {
    const shown = await showTogether(cardButton, tab, tabProps, tabButton)
    expect(shown).toHaveLength(2)

    const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])

    for (const form of shown) {
      const labels = Array.from(form.querySelectorAll('label'))
      expect(labels.length).toBeGreaterThan(0)
      for (const label of labels) {
        expect(label.control, label.textContent!).not.toBeNull()
        expect(label.control!.closest('form')).toBe(label.closest('form'))
      }
    }
  })
})
