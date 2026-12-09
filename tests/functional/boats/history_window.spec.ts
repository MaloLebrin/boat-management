import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import { countQueries } from '#tests/utils/query_counter'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatFuelLogFactory } from '#database/factories/boat_fuel_log_factory'
import { BoatIncidentFactory } from '#database/factories/boat_incident_factory'
import { BoatMaintenanceEventFactory } from '#database/factories/boat_maintenance_event_factory'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'
import BoatMaintenancePart from '#models/boat_maintenance_part'
import type Boat from '#models/boat'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import { BOAT_HISTORY_MAX_LIMIT, BOAT_HISTORY_PAGE_SIZE } from '#shared/constants/boat_history'
import type { BoatHistoryWindowProps } from '#shared/types/boat_history'

interface HistoryProps extends Partial<BoatHistoryWindowProps> {
  navigationLogs?: { id: number; status: string }[]
  maintenanceEvents?: { id: number }[]
  fuelLogs?: { id: number }[]
  incidents?: { id: number; status: string }[]
}

const ALL_HISTORY_PROPS = [
  'navigationLogs',
  'navigationLogsWindow',
  'maintenanceEvents',
  'maintenanceEventsWindow',
  'fuelLogs',
  'fuelLogsWindow',
  'incidents',
  'incidentsWindow',
]

/** Sorties terminées, la plus récente il y a `offsetDays` jours. */
async function completedTrips(boat: Boat, count: number, offsetDays = 1) {
  for (let i = 0; i < count; i++) {
    const departedAt = DateTime.now().minus({ days: offsetDays + i })
    await NavigationLogFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
      status: 'completed',
      departedAt,
      arrivedAt: departedAt.plus({ hours: 3 }),
    }).create()
  }
}

async function maintenanceEvents(boat: Boat, count: number, offsetDays = 1) {
  for (let i = 0; i < count; i++) {
    const event = await BoatMaintenanceEventFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
      performedAt: DateTime.now().minus({ days: offsetDays + i }),
    }).create()
    await BoatMaintenancePart.create({ maintenanceEventId: event.id, name: 'Filtre', quantity: 1 })
  }
}

async function fuelLogs(boat: Boat, count: number) {
  for (let i = 0; i < count; i++) {
    await BoatFuelLogFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
      fueledAt: DateTime.now().minus({ days: 1 + i }),
      quantityLiters: '10.000',
    }).create()
  }
}

async function closedIncidents(boat: Boat, count: number, offsetDays = 1) {
  for (let i = 0; i < count; i++) {
    await BoatIncidentFactory.apply('closed')
      .merge({
        boatId: boat.id,
        organizationId: boat.organizationId,
        occurredAt: DateTime.now().minus({ days: offsetDays + i }),
      })
      .create()
  }
}

/**
 * Historiques de la fiche bateau bornés (#1069) : journal de bord, entretien,
 * carburant et incidents ne chargent que leurs lignes les plus récentes, et
 * l'onglet remonte dans le temps par `<liste>Limit`.
 */
test.group('Boat show — bounded histories (functional)', (group) => {
  group.each.setup(() => truncateDb())

  async function setup() {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    return { user, boat }
  }

  test('each history loads its most recent page by default, with the full total', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await setup()
    const navPage = BOAT_HISTORY_PAGE_SIZE.navigationLogs
    const fuelPage = BOAT_HISTORY_PAGE_SIZE.fuelLogs
    await completedTrips(boat, navPage + 5)
    await fuelLogs(boat, fuelPage + 2)

    const response = await client
      .get(`/boats/${boat.id}`)
      .loginAs(user)
      .withInertiaPartialReload('boats/show', ALL_HISTORY_PROPS)
    response.assertStatus(200)
    const props = response.inertiaProps as HistoryProps

    assert.lengthOf(props.navigationLogs!, navPage)
    assert.deepEqual(props.navigationLogsWindow, {
      limit: navPage,
      total: navPage + 5,
      hasMore: true,
      nextLimit: navPage * 2,
    })

    // Le cumul de litres porte sur tout l'historique, pas sur la page chargée.
    assert.lengthOf(props.fuelLogs!, fuelPage)
    assert.equal(props.fuelLogsWindow!.total, fuelPage + 2)
    assert.equal(props.fuelLogsWindow!.totalLiters, (fuelPage + 2) * 10)

    assert.deepEqual(props.maintenanceEvents, [])
    assert.isFalse(props.maintenanceEventsWindow!.hasMore)
    assert.isFalse(props.incidentsWindow!.hasMore)
  })

  test('a larger limit in the URL goes further back in time', async ({ client, assert }) => {
    const { user, boat } = await setup()
    const navPage = BOAT_HISTORY_PAGE_SIZE.navigationLogs
    await completedTrips(boat, navPage + 5)

    const response = await client
      .get(`/boats/${boat.id}?navigationLogsLimit=${navPage * 2}`)
      .loginAs(user)
      .withInertiaPartialReload('boats/show', ['navigationLogs', 'navigationLogsWindow'])
    const props = response.inertiaProps as HistoryProps

    assert.lengthOf(props.navigationLogs!, navPage + 5)
    assert.isFalse(props.navigationLogsWindow!.hasMore)
  })

  test('an invalid limit falls back to the page size, a huge one is capped', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await setup()
    const fuelPage = BOAT_HISTORY_PAGE_SIZE.fuelLogs

    for (const raw of ['abc', '-5', '3', '1.5']) {
      const response = await client
        .get(`/boats/${boat.id}?fuelLogsLimit=${raw}`)
        .loginAs(user)
        .withInertiaPartialReload('boats/show', ['fuelLogsWindow'])
      response.assertStatus(200)
      assert.equal((response.inertiaProps as HistoryProps).fuelLogsWindow!.limit, fuelPage, raw)
    }

    const capped = await client
      .get(`/boats/${boat.id}?fuelLogsLimit=999999`)
      .loginAs(user)
      .withInertiaPartialReload('boats/show', ['fuelLogsWindow'])
    assert.equal(
      (capped.inertiaProps as HistoryProps).fuelLogsWindow!.limit,
      BOAT_HISTORY_MAX_LIMIT
    )
  })

  test('the in-progress trip stays loaded even when older than the page', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await setup()
    const navPage = BOAT_HISTORY_PAGE_SIZE.navigationLogs
    const active = await NavigationLogFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
      departedAt: DateTime.now().minus({ days: 400 }),
    }).create()
    await completedTrips(boat, navPage)

    const response = await client
      .get(`/boats/${boat.id}`)
      .loginAs(user)
      .withInertiaPartialReload('boats/show', ['navigationLogs', 'navigationLogsWindow'])
    const props = response.inertiaProps as HistoryProps

    assert.lengthOf(props.navigationLogs!, navPage + 1)
    assert.include(
      props.navigationLogs!.map((l) => l.id),
      active.id
    )
    assert.isFalse(props.navigationLogsWindow!.hasMore)
  })

  test('an open incident stays loaded even when older than the page', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await setup()
    const page = BOAT_HISTORY_PAGE_SIZE.incidents
    const open = await BoatIncidentFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
      occurredAt: DateTime.now().minus({ days: 400 }),
    }).create()
    await closedIncidents(boat, page + 3)

    const response = await client
      .get(`/boats/${boat.id}`)
      .loginAs(user)
      .withInertiaPartialReload('boats/show', ['incidents', 'incidentsWindow'])
    const props = response.inertiaProps as HistoryProps

    assert.lengthOf(props.incidents!, page + 1)
    assert.include(
      props.incidents!.map((i) => i.id),
      open.id
    )
    assert.deepInclude(props.incidentsWindow, { total: page + 4, hasMore: true })
  })

  test('maintenance 12-month counters cover the whole history, not the page', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await setup()
    const page = BOAT_HISTORY_PAGE_SIZE.maintenanceEvents
    await maintenanceEvents(boat, page + 4)
    // Hors des 12 derniers mois : comptée dans le total, pas dans les compteurs.
    await maintenanceEvents(boat, 1, 500)

    const response = await client
      .get(`/boats/${boat.id}`)
      .loginAs(user)
      .withInertiaPartialReload('boats/show', ['maintenanceEvents', 'maintenanceEventsWindow'])
    const props = response.inertiaProps as HistoryProps

    assert.lengthOf(props.maintenanceEvents!, page)
    assert.deepInclude(props.maintenanceEventsWindow, {
      total: page + 5,
      hasMore: true,
      recentEventCount: page + 4,
      recentPartCount: page + 4,
    })
  })

  test('the history groups issue the same number of queries whatever the row count', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await setup()
    const visit = async () => {
      const response = await client
        .get(`/boats/${boat.id}`)
        .loginAs(user)
        .withInertiaPartialReload('boats/show', ALL_HISTORY_PROPS)
      response.assertStatus(200)
    }

    await completedTrips(boat, 1)
    await maintenanceEvents(boat, 1)
    await fuelLogs(boat, 1)
    await closedIncidents(boat, 1)
    await visit() // réchauffe les caches de process (catalogues, modules…)
    const withOne = await countQueries(visit)

    await completedTrips(boat, 60, 2)
    await maintenanceEvents(boat, 80, 2)
    await fuelLogs(boat, 80)
    await closedIncidents(boat, 60, 2)
    const withMany = await countQueries(visit)

    assert.equal(withMany, withOne)
    // Par liste : la page (sous-requête de borne comprise) et son total.
    for (const table of ['navigation_logs', 'boat_fuel_logs']) {
      assert.equal(await countQueries(visit, { table }), 2, table)
    }
    // Incidents : idem, plus la lecture des incidents ouverts faite par la
    // disponibilité du bateau (#870), elle aussi indépendante du nombre de lignes.
    assert.equal(await countQueries(visit, { table: 'boat_incidents' }), 3)
    // Entretien : la page, le préchargement des pièces et les compteurs.
    assert.equal(await countQueries(visit, { table: 'boat_maintenance_events' }), 2)
  })
})
