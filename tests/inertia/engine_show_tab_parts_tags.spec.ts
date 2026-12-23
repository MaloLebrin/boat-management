import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))
vi.mock('@inertiajs/vue3', () => ({ usePage: () => ({ props: {} }), router: {} }))
vi.mock('@adonisjs/inertia/vue', () => ({
  Form: { template: '<form />' },
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

import EngineShowTabParts from '../../inertia/components/engines/show/tabs/EngineShowTabParts.vue'
import type { BoatShowEnginePart } from '../../inertia/types/boat_show'
import type { TagSummary } from '../../shared/types/tag'

const WINTER: TagSummary = { id: 1, name: 'Hivernage', color: 'mint' }
const URGENT: TagSummary = { id: 2, name: 'Urgent', color: 'coral' }

function part(id: number, designation: string, tags: TagSummary[]): BoatShowEnginePart {
  return {
    id,
    designation,
    reference: null,
    stock: null,
    supplier: null,
    notes: null,
    wearState: null,
    documents: [],
    photos: [],
    purchasePrice: null,
    purchasedAt: null,
    tags,
  }
}

function render(parts: BoatShowEnginePart[]) {
  return mount(EngineShowTabParts, { props: { parts, boatId: 1, engineId: 2, canManage: false } })
}

const rows = (w: ReturnType<typeof render>) =>
  w.findAll('tbody tr').map((row) => row.get('span').text())

test('filtre les pièces par tag, parmi les tags réellement portés', async () => {
  const w = render([part(1, 'Turbine', [URGENT, WINTER]), part(2, 'Anode', [WINTER])])
  const select = w.get('select')
  expect(select.findAll('option').map((option) => option.text())).toEqual([
    'common.tags.all',
    'Hivernage',
    'Urgent',
  ])

  await select.setValue('2')
  expect(rows(w)).toEqual(['Turbine'])

  // Le tag quitte sa dernière pièce : la liste redevient complète.
  await w.setProps({ parts: [part(1, 'Turbine', [WINTER]), part(2, 'Anode', [WINTER])] })
  expect(rows(w)).toEqual(['Turbine', 'Anode'])
})

test('sans pièce taguée, pas de filtre', () => {
  expect(
    render([part(1, 'Turbine', [])])
      .find('select')
      .exists()
  ).toBe(false)
})
