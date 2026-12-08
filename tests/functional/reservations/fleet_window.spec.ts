import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import { countQueries } from '#tests/utils/query_counter'
import { BoatFactory } from '#database/factories/boat_factory'
import { createCharterAdminUser } from '#tests/functional/helpers'
import BoatReservation from '#models/boat_reservation'
import type User from '#models/user'
import type Boat from '#models/boat'
import { defaultFleetReservationsSince } from '#shared/helpers/fleet_reservations_window'

interface WindowProps {
  reservations: { clientName: string }[]
  calendarEntries: { reservations: unknown[] }[]
  since: string
  olderSince: string
  hasOlderReservations: boolean
}

async function reserve(user: User, boat: Boat, startsAt: DateTime, clientName: string) {
  return BoatReservation.create({
    boatId: boat.id,
    organizationId: user.organizationId!,
    status: 'confirmed',
    startsAt,
    endsAt: startsAt.plus({ days: 7 }),
    clientName,
  })
}

/**
 * Page des réservations de la flotte bornée par une fenêtre de dates (#1069) :
 * l'historique ancien ne se charge que sur demande.
 */
test.group('Fleet reservations — date window (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('only reservations ending inside the default window are loaded', async ({
    client,
    assert,
  }) => {
    const user = await createCharterAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    await reserve(user, boat, DateTime.now().minus({ years: 2 }), 'Old client')
    await reserve(user, boat, DateTime.now().minus({ days: 3 }), 'Ongoing client')
    await reserve(user, boat, DateTime.now().plus({ months: 8 }), 'Future client')

    const response = await client.get('/reservations').loginAs(user).withInertia()
    response.assertStatus(200)
    const props = response.inertiaProps as WindowProps

    assert.sameMembers(
      props.reservations.map((r) => r.clientName),
      ['Ongoing client', 'Future client']
    )
    assert.lengthOf(props.calendarEntries[0].reservations, 2)
    assert.equal(props.since, defaultFleetReservationsSince())
    assert.isTrue(props.hasOlderReservations)
  })

  test('a "since" further back loads the older reservations', async ({ client, assert }) => {
    const user = await createCharterAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const old = DateTime.now().minus({ years: 2 })
    await reserve(user, boat, old, 'Old client')
    await reserve(user, boat, DateTime.now().plus({ days: 3 }), 'Future client')

    const since = old.minus({ months: 1 }).toISODate()!
    const response = await client.get(`/reservations?since=${since}`).loginAs(user).withInertia()
    const props = response.inertiaProps as WindowProps

    assert.lengthOf(props.reservations, 2)
    assert.equal(props.since, since)
    assert.isFalse(props.hasOlderReservations)
  })

  test('the older-reservations flag follows the boat filter', async ({ client, assert }) => {
    const user = await createCharterAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const other = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    await reserve(user, other, DateTime.now().minus({ years: 2 }), 'Old client')

    const response = await client.get(`/reservations?boatId=${boat.id}`).loginAs(user).withInertia()
    assert.isFalse((response.inertiaProps as WindowProps).hasOlderReservations)
  })

  test('an invalid "since" falls back to the default window', async ({ client, assert }) => {
    const user = await createCharterAdminUser()

    for (const since of ['2025-02-30', '0000-01-01', '0050-06-01']) {
      const response = await client.get(`/reservations?since=${since}`).loginAs(user).withInertia()
      response.assertStatus(200)
      const props = response.inertiaProps as WindowProps

      assert.equal(props.since, defaultFleetReservationsSince(), since)
      assert.isFalse(props.hasOlderReservations)
    }
  })

  test('a reservation ending on the "since" day in a UTC+ timezone stays loaded', async ({
    client,
    assert,
  }) => {
    const user = await createCharterAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    // Fin le 1er juin à 00:30 heure de Paris, soit le 31 mai à 22:30 UTC.
    await BoatReservation.create({
      boatId: boat.id,
      organizationId: user.organizationId!,
      status: 'confirmed',
      startsAt: DateTime.fromISO('2025-05-25T10:00:00Z'),
      endsAt: DateTime.fromISO('2025-05-31T22:30:00Z'),
      clientName: 'Paris client',
    })

    const response = await client.get('/reservations?since=2025-06-01').loginAs(user).withInertia()
    assert.lengthOf((response.inertiaProps as WindowProps).reservations, 1)
  })

  test('the page load issues the same number of queries whatever the row count', async ({
    client,
    assert,
  }) => {
    const user = await createCharterAdminUser()
    const boats = await BoatFactory.merge({ organizationId: user.organizationId! }).createMany(3)
    const visit = async () => {
      const response = await client.get('/reservations').loginAs(user).withInertia()
      response.assertStatus(200)
    }

    await reserve(user, boats[0], DateTime.now().plus({ days: 1 }), 'Client 0')
    await visit() // réchauffe les caches de process (catalogues, modules…)
    const withOne = await countQueries(visit)

    for (let i = 1; i <= 24; i++) {
      await reserve(user, boats[i % 3], DateTime.now().plus({ days: i * 8 }), `Client ${i}`)
    }
    const withMany = await countQueries(visit)

    assert.equal(withMany, withOne)
    assert.equal(
      await countQueries(visit, { table: 'boat_reservations' }),
      2,
      'liste + indicateur « plus ancien »'
    )
  })
})
