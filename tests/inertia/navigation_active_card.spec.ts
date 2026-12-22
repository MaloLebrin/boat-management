import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSSRApp, h, nextTick } from 'vue'
import NavigationActiveCard from '../../inertia/components/boats/show/tabs/NavigationActiveCard.vue'
import en from '../../resources/lang/en/navigation_logs.json'
import fr from '../../resources/lang/fr/navigation_logs.json'

/** Durée écoulée de la sortie en cours : libellé, rendu serveur, rafraîchissement (#1193). */

const shared = vi.hoisted(() => ({ props: {} as Record<string, unknown> }))

vi.mock('@inertiajs/vue3', () => ({ usePage: () => shared }))

vi.mock('@adonisjs/inertia/vue', () => ({
  Form: { template: '<form><slot :processing="false" :errors="{}" /></form>' },
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

vi.mock('~/components/boats/show/tabs/NavigationLogEntryQuickAdd.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('~/components/boats/show/tabs/NavigationLogUpdateForm.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('~/components/boats/show/tabs/NavigationLogCloseForm.vue', () => ({
  default: { template: '<div />' },
}))

const DEPARTED_AT = '2026-06-24T08:00:00.000Z'
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function setLocale(locale: 'en' | 'fr') {
  const active = (locale === 'fr' ? fr : en).active
  shared.props = {
    locale,
    appT: Object.fromEntries(
      Object.entries(active).map(([key, value]) => [`navigation_logs.active.${key}`, value])
    ),
  }
}

/** Place l'horloge à `elapsedMs` après le départ. */
function setElapsed(elapsedMs: number) {
  vi.setSystemTime(new Date(DEPARTED_AT).getTime() + elapsedMs)
}

const cardProps = {
  boat: { id: 7, engines: [] },
  log: {
    id: 5,
    boatId: 7,
    departedAt: DEPARTED_AT,
    departurePortId: null,
    departurePortName: 'Brest',
    windForceBeaufort: null,
    seaState: null,
    crewCount: null,
    engineHoursStart: null,
    notes: null,
    entriesCount: 0,
  },
  portOptions: [],
  canUpdate: false,
  canCreateFuelLogs: false,
} as unknown as InstanceType<typeof NavigationActiveCard>['$props']

async function mountCard() {
  const wrapper = mount(NavigationActiveCard, { props: cardProps })
  await nextTick()
  return wrapper
}

beforeEach(() => {
  vi.useFakeTimers()
  setLocale('en')
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('NavigationActiveCard — durée écoulée (#1193)', () => {
  test.each([
    ['en', 2 * DAY + 5 * HOUR + 30 * MINUTE, 'for 2d 5h30'],
    ['fr', 2 * DAY + 5 * HOUR + 30 * MINUTE, 'depuis 2j 5h30'],
    ['en', 5 * HOUR + 3 * MINUTE, 'for 5h03'],
    ['fr', 5 * HOUR + 3 * MINUTE, 'depuis 5h03'],
    ['en', DAY, 'for 1d 0h00'],
  ] as const)('%s, %i ms → « %s »', async (locale, elapsedMs, expected) => {
    setLocale(locale)
    setElapsed(elapsedMs)
    const wrapper = await mountCard()
    expect(wrapper.find('[data-testid="navigation-elapsed"]').text()).toBe(expected)
    wrapper.unmount()
  })

  test("n'affiche rien pour un départ dans le futur", async () => {
    setElapsed(-5 * MINUTE)
    const wrapper = await mountCard()
    expect(wrapper.find('[data-testid="navigation-elapsed"]').exists()).toBe(false)
    wrapper.unmount()
  })

  test('avance tant que la page reste ouverte, puis coupe sa minuterie au démontage', async () => {
    setElapsed(HOUR)
    const wrapper = await mountCard()
    expect(wrapper.text()).toContain('for 1h00')

    await vi.advanceTimersByTimeAsync(2 * MINUTE)
    expect(wrapper.text()).toContain('for 1h02')

    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  test("s'hydrate sans mismatch quand la minute change depuis le rendu serveur", async () => {
    const Host = { render: () => h(NavigationActiveCard, cardProps) }
    setElapsed(HOUR + 59 * SECOND)
    const html = await renderToString(createSSRApp(Host))

    const container = document.createElement('div')
    container.innerHTML = html
    document.body.append(container)

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    setElapsed(HOUR + MINUTE + SECOND)
    const app = createSSRApp(Host)
    app.mount(container)
    await nextTick()

    const logs = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
    expect(logs).not.toMatch(/Hydration/)
    expect(container.textContent).toContain('for 1h01')
    app.unmount()
  })
})
