import { beforeEach, expect, test, vi } from 'vitest'
import type { MouillageRow, PontoonRow, PortShowDetail, SpotRow } from '../../inertia/types/port'
import PortsShow from '../../inertia/pages/ports/show.vue'
import { mountWithStubs, routerSpies } from './helpers/mount'
import { makeSpotRow } from './helpers/spot_row'
import type {
  HarbourOfficeData,
  MarinaStayRow,
  MarinaStayStatus,
  MooringContractRow,
  MooringContractStatus,
} from '../../shared/types/marina'

vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

/** Les onglets ne sont pas l'objet de la spec : seule la suppression compte. */
const PAGE_STUBS = {
  BaseTabs: { template: '<div />' },
  MarinaMapTab: { template: '<div />' },
  PortListTab: { template: '<div />' },
}

function makePort(overrides: Partial<PortShowDetail> = {}): PortShowDetail {
  return {
    id: 7,
    name: 'Port Test',
    city: null,
    country: null,
    address: null,
    notes: null,
    pontoons: [],
    mouillages: [],
    ...overrides,
  }
}

function makeHarbour(overrides: Partial<HarbourOfficeData> = {}): HarbourOfficeData {
  return {
    stays: [],
    contracts: [],
    occupancy: { totalSpots: 0, occupiedNow: 0, rateNow: 0, rateMonth: 0 },
    arrivalsToday: [],
    departuresToday: [],
    today: '2026-07-01',
    ...overrides,
  }
}

function makeStay(id: number, status: MarinaStayStatus): MarinaStayRow {
  return {
    id,
    spotId: 1,
    spotName: 'A01',
    boatId: null,
    guestName: 'Belle Île',
    isVisitor: true,
    guestLengthM: null,
    visitorRegistration: null,
    visitorContact: null,
    clientId: null,
    clientName: null,
    arrivalOn: '2026-07-01',
    departureOn: '2026-07-04',
    nights: 3,
    status,
    nightlyRate: 30,
    services: [],
    totalAmount: 90,
    invoiceId: null,
    notes: null,
  }
}

function makeContract(id: number, status: MooringContractStatus): MooringContractRow {
  return {
    id,
    spotId: 1,
    spotName: 'A01',
    clientId: null,
    clientName: null,
    boatId: null,
    boatName: null,
    startsOn: '2026-07-01',
    endsOn: null,
    periodicity: 'monthly',
    amount: 450,
    nextInvoiceOn: null,
    status,
    lastInvoiceId: null,
    renewalDue: false,
    notes: null,
  }
}

function mountShow(port: PortShowDetail = makePort(), harbour: HarbourOfficeData = makeHarbour()) {
  return mountWithStubs(PortsShow, {
    props: { port, boats: [], harbour, clients: [] },
    stubs: PAGE_STUBS,
  })
}

async function clickDelete(w: ReturnType<typeof mountShow>) {
  const deleteButton = w.findAll('button').find((b) => b.text().includes('common.delete'))
  await deleteButton!.trigger('click')
}

beforeEach(() => {
  window.alert = vi.fn()
})

test('clicking delete opens a confirmation modal without deleting immediately (#398)', async () => {
  const w = mountShow()
  expect(w.find('[data-base-confirm-modal]').exists()).toBe(false)

  const deleteButton = w.findAll('button').find((b) => b.text().includes('common.delete'))
  await deleteButton!.trigger('click')

  expect(w.find('[data-base-confirm-modal]').exists()).toBe(true)
  expect(routerSpies.delete).not.toHaveBeenCalled()
})

test('confirming the modal deletes the port (#398)', async () => {
  const w = mountShow(makePort({ id: 9 }))
  const deleteButton = w.findAll('button').find((b) => b.text().includes('common.delete'))
  await deleteButton!.trigger('click')

  await w.find('[data-confirm]').trigger('click')

  expect(routerSpies.delete).toHaveBeenCalledWith('/ports/9')
})

/**
 * Un bateau est rattaché à une **place**, jamais au ponton : `PontoonRow` /
 * `MouillageRow` exposent `spots[].boat`, pas de `boats`. La garde de
 * `handleDeletePort` lisait `p.boats.length` — ces fixtures reprennent donc la
 * forme réellement envoyée par `PortService.getWithPontoonsAndMouillagesOrFail`.
 */
function makePontoon(spots: SpotRow[]): PontoonRow {
  return { id: 1, name: 'Ponton A', description: null, positionX: null, positionY: null, spots }
}

function makeMouillage(spots: SpotRow[]): MouillageRow {
  return {
    id: 2,
    name: 'Corps-morts',
    description: null,
    positionX: null,
    positionY: null,
    spots,
  }
}

function makeSpot(name: string, boat: SpotRow['boat'] = null): SpotRow {
  return makeSpotRow({ id: name.charCodeAt(0) + name.length, name, boat })
}

test('a port with a boat moored on a pontoon spot shows an alert instead of the confirmation modal', async () => {
  const w = mountShow(
    makePort({
      pontoons: [makePontoon([makeSpot('A01'), makeSpot('A02', { id: 1, name: 'Sea Breeze' })])],
    })
  )
  const deleteButton = w.findAll('button').find((b) => b.text().includes('common.delete'))
  await deleteButton!.trigger('click')

  expect(w.find('[data-base-confirm-modal]').exists()).toBe(false)
  expect(window.alert).toHaveBeenCalledWith('ports.hasBoats')
  expect(routerSpies.delete).not.toHaveBeenCalled()
})

test('a port with a boat moored on a mouillage spot shows an alert instead of the confirmation modal', async () => {
  const w = mountShow(
    makePort({
      mouillages: [makeMouillage([makeSpot('B08', { id: 3, name: 'Albatros' })])],
    })
  )
  const deleteButton = w.findAll('button').find((b) => b.text().includes('common.delete'))
  await deleteButton!.trigger('click')

  expect(w.find('[data-base-confirm-modal]').exists()).toBe(false)
  expect(window.alert).toHaveBeenCalledWith('ports.hasBoats')
  expect(routerSpies.delete).not.toHaveBeenCalled()
})

test('a port whose pontoons and mouillages are all free still opens the confirmation modal', async () => {
  const w = mountShow(
    makePort({
      pontoons: [makePontoon([makeSpot('A01'), makeSpot('A02')])],
      mouillages: [makeMouillage([makeSpot('B08')])],
    })
  )
  const deleteButton = w.findAll('button').find((b) => b.text().includes('common.delete'))
  await deleteButton!.trigger('click')

  expect(w.find('[data-base-confirm-modal]').exists()).toBe(true)
  expect(window.alert).not.toHaveBeenCalled()
  expect(routerSpies.delete).not.toHaveBeenCalled()
})

/**
 * Même garde que `PortService.deleteForUser` (#1181) : une escale attendue ou
 * en cours, un contrat actif disparaîtraient avec le port par la cascade.
 */
test.each(['expected', 'arrived'] as const)(
  'a port with a %s stay shows an alert instead of the confirmation modal (#1181)',
  async (status) => {
    const w = mountShow(makePort(), makeHarbour({ stays: [makeStay(1, status)] }))
    await clickDelete(w)

    expect(w.find('[data-base-confirm-modal]').exists()).toBe(false)
    expect(window.alert).toHaveBeenCalledWith('ports.hasActiveBooking')
    expect(routerSpies.delete).not.toHaveBeenCalled()
  }
)

test('a port with an active mooring contract shows an alert instead of the confirmation modal (#1181)', async () => {
  const w = mountShow(makePort(), makeHarbour({ contracts: [makeContract(1, 'active')] }))
  await clickDelete(w)

  expect(w.find('[data-base-confirm-modal]').exists()).toBe(false)
  expect(window.alert).toHaveBeenCalledWith('ports.hasActiveBooking')
  expect(routerSpies.delete).not.toHaveBeenCalled()
})

test('closed or cancelled stays and terminated contracts do not block the deletion (#1181)', async () => {
  const w = mountShow(
    makePort(),
    makeHarbour({
      stays: [makeStay(1, 'departed'), makeStay(2, 'invoiced'), makeStay(3, 'cancelled')],
      contracts: [makeContract(1, 'terminated')],
    })
  )
  await clickDelete(w)

  expect(w.find('[data-base-confirm-modal]').exists()).toBe(true)
  expect(window.alert).not.toHaveBeenCalled()
})
