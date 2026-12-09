import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const routerGet = vi.fn()

vi.mock('@inertiajs/vue3', async () => {
  const actual = await vi.importActual<typeof import('@inertiajs/vue3')>('@inertiajs/vue3')
  return {
    ...actual,
    Head: { template: '<div><slot /></div>' },
    router: { get: (...args: unknown[]) => routerGet(...args) },
    usePage: () => ({ props: { appT: {}, locale: 'en' } }),
  }
})

vi.mock('~/components/reservations/ReservationTimeline.vue', () => ({
  default: { template: '<div data-testid="timeline" />' },
}))

vi.mock('~/components/reservations/FleetReservationList.vue', () => ({
  default: { template: '<div data-testid="list" />' },
}))

vi.mock('~/components/reservations/ReservationCreateButton.vue', () => ({
  default: {
    props: ['boats', 'selectedBoatId'],
    template: '<div data-testid="create-button" />',
  },
}))

import ReservationsIndex from '../../inertia/pages/reservations/index.vue'

const boats = [
  { id: 5, name: 'Mistral' },
  { id: 6, name: 'Bora Bora' },
]

const baseProps = {
  reservations: [],
  calendarEntries: [],
  boats,
  selectedBoatId: null,
  selectedType: null,
  since: '2026-06-01',
  olderSince: '2025-12-01',
  hasOlderReservations: true,
  canCreateQuote: false,
}

let matchMediaMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  routerGet.mockClear()
  matchMediaMock = vi.fn().mockReturnValue({ matches: false })
  vi.stubGlobal('matchMedia', matchMediaMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

test('boat filter select has an explicit label', () => {
  const w = mount(ReservationsIndex, { props: baseProps })
  const label = w.find('label')
  expect(label.exists()).toBe(true)
  expect(label.text()).toBe('reservations.fleet.filterLabel')
})

test('boat filter shows "all boats" as the selected option when unfiltered', () => {
  const w = mount(ReservationsIndex, { props: baseProps })
  const select = w.get('#fleet-boat-filter')
  expect((select.element as HTMLSelectElement).value).toBe('')
  // Exactly one empty-value option: the "all boats" placeholder, no duplicate.
  const emptyOptions = select.findAll('option').filter((o) => o.attributes('value') === '')
  expect(emptyOptions).toHaveLength(1)
  expect(emptyOptions[0].text()).toBe('reservations.calendar.allBoats')
})

test('charter type filter shows "all types" as the selected option when unfiltered (#585)', () => {
  const w = mount(ReservationsIndex, { props: baseProps })
  const select = w.get('#fleet-type-filter')
  expect((select.element as HTMLSelectElement).value).toBe('')
  const emptyOptions = select.findAll('option').filter((o) => o.attributes('value') === '')
  expect(emptyOptions).toHaveLength(1)
  expect(emptyOptions[0].text()).toBe('reservations.fleet.allTypes')
  expect(select.findAll('option').map((o) => o.attributes('value'))).toEqual([
    '',
    'bareboat',
    'skippered',
    'day_charter',
    'cabin',
    'other',
  ])
})

test('changing the charter type filter navigates with the type (#585)', async () => {
  const w = mount(ReservationsIndex, { props: baseProps })
  await w.get('#fleet-type-filter').setValue('skippered')
  expect(routerGet).toHaveBeenCalledWith(
    '/reservations',
    { type: 'skippered', since: '2026-06-01' },
    expect.objectContaining({ preserveScroll: true })
  )
})

test('changing one filter keeps the other one applied (#585)', async () => {
  const w = mount(ReservationsIndex, {
    props: { ...baseProps, selectedBoatId: 6 },
  })
  await w.get('#fleet-type-filter').setValue('cabin')
  expect(routerGet).toHaveBeenCalledWith(
    '/reservations',
    { boatId: '6', type: 'cabin', since: '2026-06-01' },
    expect.objectContaining({ preserveScroll: true })
  )
})

test('changing the filter navigates with the boat id', async () => {
  const w = mount(ReservationsIndex, { props: baseProps })
  await w.get('#fleet-boat-filter').setValue('6')
  expect(routerGet).toHaveBeenCalledWith(
    '/reservations',
    { boatId: '6', since: '2026-06-01' },
    expect.objectContaining({ preserveScroll: true })
  )
})

test('single-boat fleet: no boat filter, the charter type filter still works alone (#823)', async () => {
  const w = mount(ReservationsIndex, { props: { ...baseProps, boats: [boats[0]] } })
  expect(w.find('#fleet-boat-filter').exists()).toBe(false)
  expect(w.find('#fleet-type-filter').exists()).toBe(true)

  await w.get('#fleet-type-filter').setValue('cabin')
  expect(routerGet).toHaveBeenCalledWith(
    '/reservations',
    { type: 'cabin', since: '2026-06-01' },
    expect.objectContaining({ preserveScroll: true })
  )
})

test('renders a create-reservation button fed with the fleet boats', () => {
  const w = mount(ReservationsIndex, { props: baseProps })
  const btn = w.get('[data-testid="create-button"]')
  expect(btn.exists()).toBe(true)
})

test('defaults to the fleet timeline view on wide viewports', () => {
  const w = mount(ReservationsIndex, { props: baseProps })
  expect(w.find('[data-testid="timeline"]').exists()).toBe(true)
  expect(w.find('[data-testid="list"]').exists()).toBe(false)
})

test('defaults to the list view on narrow viewports', async () => {
  matchMediaMock.mockReturnValue({ matches: true })
  const w = mount(ReservationsIndex, { props: baseProps })
  await w.vm.$nextTick()
  expect(w.find('[data-testid="list"]').exists()).toBe(true)
  expect(w.find('[data-testid="timeline"]').exists()).toBe(false)
})

test('shows the loaded window and loads older reservations with a partial reload (#1069)', async () => {
  const w = mount(ReservationsIndex, { props: { ...baseProps, selectedBoatId: 6 } })
  expect(w.get('[data-testid="reservations-window"]').text()).toContain(
    'reservations.fleet.window.since'
  )
  await w.get('[data-testid="reservations-load-older"]').trigger('click')
  expect(routerGet).toHaveBeenCalledWith(
    '/reservations',
    { boatId: '6', since: '2025-12-01' },
    expect.objectContaining({
      only: ['reservations', 'calendarEntries', 'since', 'olderSince', 'hasOlderReservations'],
      preserveScroll: true,
      preserveState: true,
    })
  )
})

test('hides the "show older" button when nothing precedes the window (#1069)', () => {
  const w = mount(ReservationsIndex, { props: { ...baseProps, hasOlderReservations: false } })
  expect(w.find('[data-testid="reservations-load-older"]').exists()).toBe(false)
  expect(w.get('[data-testid="reservations-window"]').text()).toContain(
    'reservations.fleet.window.noOlder'
  )
})
