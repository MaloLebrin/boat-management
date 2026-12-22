import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import BoatShowTabFuelLogs from '../../inertia/components/boats/show/tabs/BoatShowTabFuelLogs.vue'

vi.mock('@inertiajs/vue3', () => ({
  router: { delete: vi.fn() },
  useForm: () => ({ errors: {}, processing: false, post: vi.fn(), data: vi.fn(() => ({})) }),
  usePage: () => ({
    props: {
      appT: {
        'boats.options.engineKind.inboard': 'In-bord',
        'boats.options.strokeTypeShort.4_stroke': '4T',
        'fuel_logs.count': '{count} plein(s)',
        'fuel_logs.perLiter': '{price}/L',
      },
      locale: 'fr',
      organizationCurrency: 'CHF',
    },
  }),
}))

vi.mock('~/components/base/BaseButton.vue', () => ({
  default: {
    template: '<button :type="type"><slot /></button>',
    props: ['type', 'variant', 'size', 'disabled', 'route'],
  },
}))

vi.mock('~/components/boats/show/tabs/BoatFuelLogForm.vue', () => ({
  default: { template: '<form />' },
}))

const boat = {
  id: 42,
  name: 'Bora Bora',
  engines: [{ id: 7, kind: 'inboard', brand: 'Volvo Penta', model: 'D2-40' }],
} as any

const fuelLogs = [
  {
    id: 1,
    fueledAt: '2026-06-25',
    quantityLiters: 50,
    pricePerLiter: null,
    totalCost: null,
    boatEngineId: 7,
    engineHoursAtFueling: null,
    supplier: null,
    notes: null,
  },
] as any

describe('BoatShowTabFuelLogs', () => {
  test('translates the engine kind in the log caption instead of the raw token (#472)', () => {
    const wrapper = mount(BoatShowTabFuelLogs, {
      props: { boat, fuelLogs, canManage: true, canDelete: false },
    })

    expect(wrapper.text()).toContain('In-bord — Volvo Penta — D2-40')
    expect(wrapper.text()).not.toContain('inboard')
  })

  test('appends the engine cycle to the log caption', () => {
    const dieselBoat = {
      ...boat,
      engines: [{ id: 7, kind: 'inboard', fuel: 'diesel', brand: 'Volvo Penta', model: 'D2-40' }],
    } as any
    const wrapper = mount(BoatShowTabFuelLogs, {
      props: { boat: dieselBoat, fuelLogs, canManage: true, canDelete: false },
    })

    expect(wrapper.text()).toContain('In-bord — Volvo Penta — D2-40 · 4T')
  })

  test('renders no engine caption when the log is not tied to an engine', () => {
    const orphanLog = [{ ...fuelLogs[0], boatEngineId: null }] as any
    const wrapper = mount(BoatShowTabFuelLogs, {
      props: { boat, fuelLogs: orphanLog, canManage: true, canDelete: false },
    })

    expect(wrapper.text()).not.toContain('In-bord')
  })

  test.each([
    { amounts: { totalCost: 92.5 }, expected: '92,50 CHF' },
    { amounts: { pricePerLiter: 1.8505 }, expected: '1,8505 CHF/L' },
  ])('renders $expected in the organization currency (#1227)', ({ amounts, expected }) => {
    const wrapper = mount(BoatShowTabFuelLogs, {
      props: {
        boat,
        fuelLogs: [{ ...fuelLogs[0], ...amounts }] as any,
        canManage: true,
        canDelete: false,
      },
    })

    // `Intl` sépare le montant de la devise par une espace insécable.
    expect(wrapper.text().replace(/\s/g, ' ')).toContain(expected)
    expect(wrapper.text()).not.toContain('€')
  })
})
