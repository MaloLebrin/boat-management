import { mount, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  const { ref } = await import('vue')
  return { ...inertiaMock(), useRemember: (initial: unknown) => ref(initial) }
})
vi.mock('@adonisjs/inertia/vue', () => ({
  Form: {
    props: ['action'],
    template: '<form :data-method="action.method"><slot :processing="false" :errors="{}" /></form>',
  },
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))
vi.mock('~/components/base/BaseModal.vue', () => ({
  default: { props: ['open', 'title'], template: '<div v-if="open"><slot /></div>' },
}))

import BoatGenericEquipmentFields from '../../inertia/components/boats/equipment/BoatGenericEquipmentFields.vue'
import BoatSafetyEquipmentModals from '../../inertia/components/boats/safety/BoatSafetyEquipmentModals.vue'
import type {
  BoatShowGenericEquipment,
  BoatShowSafetyEquipment,
} from '../../shared/types/boat_show'
import { resetInertiaMock } from './helpers/inertia_mock'

const generic: BoatShowGenericEquipment = {
  id: 4,
  category: 'navigation',
  name: 'GPS',
  brand: null,
  model: null,
  equipmentModelId: null,
  quantity: 1,
  status: 'ok',
  notes: null,
  purchasePrice: 250.5,
  purchasedAt: '2024-03-15',
}

const safety: BoatShowSafetyEquipment = {
  id: 8,
  equipmentType: 'life_jacket',
  quantity: 2,
  expiryDate: null,
  status: 'ok',
  notes: null,
  purchasePrice: 129.99,
  purchasedAt: '2023-07-01',
}

function purchaseValues(w: VueWrapper) {
  return ['purchasePrice', 'purchasedAt'].map(
    (name) => w.find<HTMLInputElement>(`input[name="${name}"]`).element.value
  )
}

const mountGeneric = (item: BoatShowGenericEquipment | null) =>
  mount(BoatGenericEquipmentFields, { props: { errors: {}, item } })

const mountSafety = (editingItem: BoatShowSafetyEquipment | null, createOpen = false) =>
  mount(BoatSafetyEquipmentModals, {
    props: { boatId: 3, createEquipmentType: '', createOpen, editingItem },
  })

beforeEach(() => resetInertiaMock())

describe('generic equipment form', () => {
  test('editing prefills the purchase price and date', () => {
    expect(purchaseValues(mountGeneric(generic))).toEqual(['250.5', '2024-03-15'])
  })

  test('a zero price is prefilled, not shown as empty', () => {
    expect(purchaseValues(mountGeneric({ ...generic, purchasePrice: 0 }))[0]).toBe('0')
  })

  test('switching to another item follows its purchase data', async () => {
    const w = mountGeneric(generic)
    await w.setProps({ item: { ...generic, id: 5, purchasePrice: null, purchasedAt: null } })
    expect(purchaseValues(w)).toEqual(['', ''])
  })

  test('creating starts empty', () => {
    expect(purchaseValues(mountGeneric(null))).toEqual(['', ''])
  })
})

describe('safety equipment modals', () => {
  test('editing prefills the purchase price and date', () => {
    const w = mountSafety(safety)
    expect(w.find('form').attributes('data-method')).toBe('put')
    expect(purchaseValues(w)).toEqual(['129.99', '2023-07-01'])
  })

  test('a zero price is prefilled, not shown as empty', () => {
    expect(purchaseValues(mountSafety({ ...safety, purchasePrice: 0 }))[0]).toBe('0')
  })

  test('an item without purchase data opens with empty fields', () => {
    const w = mountSafety({ ...safety, purchasePrice: null, purchasedAt: null })
    expect(purchaseValues(w)).toEqual(['', ''])
  })

  test('creating starts empty', () => {
    expect(purchaseValues(mountSafety(null, true))).toEqual(['', ''])
  })
})
