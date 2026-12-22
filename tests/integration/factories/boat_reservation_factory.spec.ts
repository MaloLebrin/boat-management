import { test } from '@japa/runner'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'

/**
 * Depuis #1180, la base refuse deux réservations `confirmed` qui se chevauchent
 * sur un même bateau. La factory ne doit donc pas en produire par défaut : un
 * test qui crée plusieurs réservations sans préciser statut ni dates échouait
 * au hasard (#1214).
 */
test.group('BoatReservationFactory (#1214)', () => {
  test('defaults to a status that cannot hit the confirmed-overlap constraint', async ({
    assert,
  }) => {
    const reservation = await BoatReservationFactory.make()
    assert.equal(reservation.status, 'option')
  })

  test('many default reservations fit on the same boat', async ({ assert }) => {
    const boat = await BoatFactory.with('organization').create()
    const reservations = await BoatReservationFactory.merge({
      boatId: boat.id,
      organizationId: boat.organizationId,
    }).createMany(20)
    assert.lengthOf(reservations, 20)
  })
})
