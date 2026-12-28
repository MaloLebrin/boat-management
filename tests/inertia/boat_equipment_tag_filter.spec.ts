import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import type { TagSummary } from '../../shared/types/tag'

vi.mock('~/composables/use_t', () => ({ useT: () => ({ t: (key: string) => key }) }))
vi.mock('~/composables/use_engine_form_draft', () => ({ shouldReopenEngineForm: () => false }))
vi.mock('~/composables/use_generic_equipment_form_draft', () => ({
  shouldReopenGenericEquipmentForm: () => false,
}))

import BoatShowTabEquipment from '../../inertia/components/boats/show/tabs/BoatShowTabEquipment.vue'

const WINTER: TagSummary = { id: 1, name: 'Hivernage', color: 'mint' }
const URGENT: TagSummary = { id: 2, name: 'Urgent', color: 'coral' }

/** Carte réduite aux identifiants reçus ; `prop` nomme la liste de la vraie carte. */
const card = (name: string, prop: string) => ({
  props: [prop],
  template: `<div data-card="${name}">{{ [].concat(${prop} ?? []).map((row) => row.id).join(',') }}</div>`,
})

function render() {
  return mount(BoatShowTabEquipment, {
    props: {
      boat: {
        id: 7,
        engines: [
          { id: 1, status: 'operational', tags: [WINTER] },
          { id: 2, status: 'operational', tags: [] },
        ],
        sails: [
          { id: 3, tags: [WINTER, URGENT] },
          { id: 4, tags: [] },
        ],
        rig: { id: 5, tags: [] },
        safetyEquipment: [{ id: 6, tags: [] }],
        genericEquipment: [{ id: 7, tags: [WINTER] }],
      },
      batteries: [{ id: 8, tags: [URGENT] }],
      tanks: [{ id: 9, tags: [] }],
      canManageEquipment: false,
      canManageActions: false,
      safetyCompliance: {},
    } as never,
    global: {
      stubs: {
        BoatEquipmentAddModal: true,
        BoatEquipmentActionModal: true,
        BoatSafetyCompliancePanel: { template: '<div data-card="compliance" />' },
        BoatShowEnginesCard: card('engines', 'engines'),
        BoatShowSailsCard: card('sails', 'sails'),
        BoatShowRigCard: card('rig', 'rig'),
        BoatSafetyEquipmentCard: card('safety', 'items'),
        BoatGenericEquipmentCard: card('generic', 'items'),
        BoatShowBatteriesSection: card('batteries', 'batteries'),
        BoatShowTanksSection: card('tanks', 'tanks'),
      },
    },
  })
}

const cards = (w: ReturnType<typeof render>) =>
  Object.fromEntries(w.findAll('[data-card]').map((el) => [el.attributes('data-card'), el.text()]))

test('le filtre par tag porte sur tous les équipements, moteurs compris', async () => {
  const w = render()
  expect(cards(w)).toEqual({
    engines: '2,1',
    sails: '3,4',
    rig: '5',
    compliance: '',
    safety: '6',
    generic: '7',
    batteries: '8',
    tanks: '9',
  })

  const enginesFiltered = () => w.get('[data-card="engines"]').attributes('is-filtered')
  expect(enginesFiltered()).toBe('false')

  await w.get('select').setValue('1')
  expect(enginesFiltered()).toBe('true')
  expect(cards(w)).toEqual({ engines: '1', sails: '3', generic: '7' })
  await w.get('select').setValue('2')
  expect(cards(w)).toEqual({ sails: '3', batteries: '8' })
})

test('il se combine avec le filtre par type, et le dit quand rien ne correspond', async () => {
  const w = render()
  await w.get('select').setValue('2')
  const pick = (label: string) =>
    w
      .findAll('button')
      .find((button) => button.text() === label)!
      .trigger('click')

  await pick('boats.equipmentAddModal.categories.sail')
  expect(cards(w)).toEqual({ sails: '3' })
  await pick('boats.equipmentAddModal.categories.engine')
  expect(cards(w)).toEqual({})
  expect(w.find('[data-testid="equipment-filter-empty"]').exists()).toBe(true)

  await w.get('select').setValue('')
  expect(cards(w)).toEqual({ engines: '2,1' })
  expect(w.find('[data-testid="equipment-filter-empty"]').exists()).toBe(false)
})
