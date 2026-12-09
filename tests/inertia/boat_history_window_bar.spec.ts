import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import BoatHistoryWindowBar from '../../inertia/components/boats/show/BoatHistoryWindowBar.vue'

const pageProps: Record<string, unknown> = {}
const reload = vi.fn()

vi.mock('@inertiajs/vue3', () => ({
  router: { reload: (...args: unknown[]) => reload(...args) },
  usePage: () => ({ props: pageProps }),
}))

vi.mock('~/components/base/BaseButton.vue', () => ({
  default: {
    template: '<button :type="type" :disabled="disabled"><slot /></button>',
    props: ['type', 'variant', 'size', 'disabled'],
  },
}))

function setProps(window: unknown) {
  for (const key of Object.keys(pageProps)) delete pageProps[key]
  Object.assign(pageProps, {
    locale: 'fr',
    appT: {
      'boats.show.historyWindow.shown': '{shown} sur {total}',
      'boats.show.historyWindow.loadOlder': 'Afficher plus ancien',
    },
    fuelLogsWindow: window,
  })
}

/** Pied de liste d'un historique borné de la fiche bateau (#1069). */
describe('BoatHistoryWindowBar', () => {
  beforeEach(() => reload.mockClear())

  test('renders nothing while the whole history fits in the page', () => {
    setProps({ limit: 50, total: 3, hasMore: false, nextLimit: 100 })
    const wrapper = mount(BoatHistoryWindowBar, { props: { list: 'fuelLogs', shown: 3 } })
    expect(wrapper.find('[data-testid="history-window-fuelLogs"]').exists()).toBe(false)
  })

  test('renders nothing before the deferred group arrives', () => {
    setProps(undefined)
    const wrapper = mount(BoatHistoryWindowBar, { props: { list: 'fuelLogs', shown: 0 } })
    expect(wrapper.html()).not.toContain('history-window')
  })

  test('« Afficher plus ancien » partially reloads the list with a wider limit', async () => {
    setProps({ limit: 50, total: 120, hasMore: true, nextLimit: 100, totalLiters: 0 })
    const wrapper = mount(BoatHistoryWindowBar, { props: { list: 'fuelLogs', shown: 50 } })

    expect(wrapper.text()).toContain('50 sur 120')
    await wrapper.find('[data-testid="history-load-older-fuelLogs"]').trigger('click')

    expect(reload).toHaveBeenCalledTimes(1)
    const options = reload.mock.calls[0][0] as { only: string[]; data: Record<string, number> }
    expect(options.only).toEqual(['fuelLogs', 'fuelLogsWindow'])
    expect(options.data).toEqual({ fuelLogsLimit: 100 })
  })

  test('hides the button once the cap is reached', () => {
    setProps({ limit: 2000, total: 2500, hasMore: false, nextLimit: 2000 })
    const wrapper = mount(BoatHistoryWindowBar, { props: { list: 'fuelLogs', shown: 2000 } })
    expect(wrapper.text()).toContain('2000 sur 2500')
    expect(wrapper.find('[data-testid="history-load-older-fuelLogs"]').exists()).toBe(false)
  })
})
