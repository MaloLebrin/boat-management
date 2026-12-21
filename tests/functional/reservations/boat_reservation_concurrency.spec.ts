import { test } from '@japa/runner'
import type { Assert } from '@japa/assert'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import { truncateDb } from '#tests/utils/db'
import { createCharterAdminUser } from '#tests/functional/helpers'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import BoatReservation from '#models/boat_reservation'
import BoatReservationService from '#services/boat_reservation_service'
import {
  ReservationConflictError,
  ReservationValidationError,
} from '#exceptions/reservation_errors'
import { BoatUnavailableError } from '#exceptions/boat_errors'
import BoatModel from '#models/boat'
import type Boat from '#models/boat'
import type User from '#models/user'

/**
 * Écritures concurrentes sur un même bateau (#1180).
 *
 * Suite `functional` et non `integration` : celle-ci enveloppe chaque test dans
 * une transaction globale, donc une seule connexion — deux écritures ne s'y
 * concurrencent jamais. Ici, chaque `db.transaction` du service prend sa propre
 * connexion du pool, comme deux requêtes HTTP en production.
 */

const SLOT = { startsAt: '2027-08-10T10:00', endsAt: '2027-08-12T10:00' }

async function setup(): Promise<{ user: User; boat: Boat; service: BoatReservationService }> {
  const user = await createCharterAdminUser()
  const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
  const service = await app.container.make(BoatReservationService)
  return { user, boat, service }
}

function activeOn(boatId: number) {
  return BoatReservation.query().where('boatId', boatId).whereNot('status', 'cancelled')
}

function assertOneWinner(assert: Assert, results: PromiseSettledResult<unknown>[]) {
  const fulfilled = results.filter((r) => r.status === 'fulfilled')
  const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
  assert.lengthOf(fulfilled, 1)
  assert.lengthOf(rejected, results.length - 1)
  for (const r of rejected) assert.instanceOf(r.reason, ReservationConflictError)
}

test.group('Reservations — concurrent writes on one boat (#1180)', (group) => {
  group.each.setup(() => truncateDb())

  test('two simultaneous confirmed creations: only one is accepted', async ({ assert }) => {
    const { user, boat, service } = await setup()
    const payload = { ...SLOT, clientName: 'Race', status: 'confirmed' as const }

    const results = await Promise.allSettled([
      service.create(user, boat, payload),
      service.create(user, boat, payload),
    ])

    assertOneWinner(assert, results)
    assert.lengthOf(await activeOn(boat.id).where('status', 'confirmed'), 1)
  })

  test('two simultaneous options: only one hold is created', async ({ assert }) => {
    const { user, boat, service } = await setup()
    const payload = { ...SLOT, clientName: 'Race', status: 'option' as const }

    const results = await Promise.allSettled([
      service.create(user, boat, payload),
      service.create(user, boat, payload),
    ])

    assertOneWinner(assert, results)
    assert.lengthOf(await activeOn(boat.id), 1)
  })

  test('a public request racing an internal option on the same slot: only one wins', async ({
    assert,
  }) => {
    const { user, boat, service } = await setup()
    const startsAt = DateTime.fromISO('2027-08-10T00:00', { zone: 'Europe/Paris' })
    const endsAt = DateTime.fromISO('2027-08-12T00:00', { zone: 'Europe/Paris' })

    const results = await Promise.allSettled([
      service.create(user, boat, {
        startsAt: startsAt.toUTC().toISO()!,
        endsAt: endsAt.toUTC().toISO()!,
        clientName: 'Interne',
        status: 'option',
      }),
      service.createPublicRequest(boat, {
        startsAt,
        endsAt,
        clientName: 'Public',
        clientEmail: 'public@example.com',
        clientPhone: null,
        notes: null,
        locale: 'fr',
      }),
    ])

    assertOneWinner(assert, results)
    assert.lengthOf(await activeOn(boat.id), 1)
  })

  test('moving a confirmed booking onto a slot being confirmed concurrently: only one lands', async ({
    assert,
  }) => {
    const { user, boat, service } = await setup()
    const { reservation: existing } = await service.create(user, boat, {
      startsAt: '2027-09-01T10:00',
      endsAt: '2027-09-03T10:00',
      clientName: 'Déjà posée',
      status: 'confirmed',
    })

    const results = await Promise.allSettled([
      service.create(user, boat, { ...SLOT, clientName: 'Nouvelle', status: 'confirmed' }),
      service.update(user, boat, existing.id, SLOT),
    ])

    assertOneWinner(assert, results)
    const confirmed = await activeOn(boat.id).where('status', 'confirmed').orderBy('startsAt')
    const onSlot = confirmed.filter((r) => r.startsAt.toUTC().toISODate() === '2027-08-10')
    assert.lengthOf(onSlot, 1)
  })

  test('eight parallel POSTs (issue reproduction): one confirmed reservation', async ({
    client,
    assert,
  }) => {
    const { user, boat } = await setup()

    await Promise.all(
      Array.from({ length: 8 }, () =>
        client
          .post(`/boats/${boat.id}/reservations`)
          .form({ ...SLOT, clientName: 'Race test', status: 'confirmed' })
          .loginAs(user)
          .redirects(0)
      )
    )

    assert.lengthOf(await activeOn(boat.id).where('status', 'confirmed'), 1)
  })

  test('the database refuses two overlapping confirmed rows written without the service', async ({
    assert,
  }) => {
    const { user, boat } = await setup()
    const row = {
      boatId: boat.id,
      organizationId: user.organizationId!,
      status: 'confirmed' as const,
      startsAt: DateTime.fromISO('2027-08-10T10:00Z'),
      endsAt: DateTime.fromISO('2027-08-12T10:00Z'),
    }
    await BoatReservationFactory.merge(row).create()

    await assert.rejects(
      () =>
        BoatReservationFactory.merge({
          ...row,
          startsAt: DateTime.fromISO('2027-08-11T10:00Z'),
          endsAt: DateTime.fromISO('2027-08-13T10:00Z'),
        }).create(),
      /boat_reservations_no_confirmed_overlap/
    )

    // La règle métier reste celle de `checkConflict` : contiguës (fin = début)
    // ou annulée, pas de chevauchement ; une option n'est pas visée.
    await BoatReservationFactory.merge({
      ...row,
      startsAt: row.endsAt,
      endsAt: DateTime.fromISO('2027-08-14T10:00Z'),
    }).create()
    await BoatReservationFactory.merge({ ...row, status: 'cancelled' }).create()
    await BoatReservationFactory.merge({ ...row, status: 'option' }).create()
  })

  test('cancelling and confirming the same option at once never revives the cancellation', async ({
    assert,
  }) => {
    const { user, boat, service } = await setup()
    const { reservation: option } = await service.create(user, boat, {
      ...SLOT,
      clientName: 'Option',
      status: 'option',
    })

    const results = await Promise.allSettled([
      service.update(user, boat, option.id, { status: 'cancelled' }),
      service.update(user, boat, option.id, { status: 'confirmed' }),
    ])

    // Annulation d'abord : la confirmation lit `cancelled` sous verrou et est
    // refusée. Confirmation d'abord : l'annulation reste permise. Dans les deux
    // cas, une annulation est définitive.
    await option.refresh()
    assert.equal(option.status, 'cancelled')
    for (const r of results) {
      if (r.status === 'rejected') assert.instanceOf(r.reason, ReservationValidationError)
    }
  })

  test('a boat sold after being loaded refuses the reservation (status read under the lock)', async ({
    assert,
  }) => {
    const { user, boat, service } = await setup()
    // `boat` est l'objet chargé par le contrôleur ; la vente arrive entre-temps.
    await BoatModel.query().where('id', boat.id).update({ status: 'sold' })
    assert.notEqual(boat.status, 'sold')

    await assert.rejects(
      () => service.create(user, boat, { ...SLOT, clientName: 'Trop tard', status: 'confirmed' }),
      BoatUnavailableError
    )
    assert.lengthOf(await activeOn(boat.id), 0)
  })
})
