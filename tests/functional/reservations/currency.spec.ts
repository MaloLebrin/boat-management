import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import { BoatFactory } from '#database/factories/boat_factory'
import { ClientFactory } from '#database/factories/client_factory'
import BoatPricing from '#models/boat_pricing'
import BoatReservation from '#models/boat_reservation'
import Organization from '#models/organization'
import ApiTokenService from '#services/api_token_service'
import type { BoatReservationRow } from '#shared/types/reservation'

/**
 * Devise des réservations servies aux écrans et à l'API (#1191) : celle du tarif
 * du bateau, sinon la devise de travail de l'organisation.
 */
async function setup() {
  const user = await createEnterpriseAdminUser()
  const organizationId = user.organizationId!
  const organization = await Organization.findOrFail(organizationId)
  await organization.merge({ currency: 'USD' }).save()

  const priced = await BoatFactory.merge({ organizationId }).create()
  const unpriced = await BoatFactory.merge({ organizationId }).create()
  await BoatPricing.create({
    organizationId,
    boatId: priced.id,
    baseDailyPrice: '100',
    currency: 'GBP',
  })

  const customer = await ClientFactory.merge({ organizationId }).create()
  for (const boat of [priced, unpriced]) {
    await BoatReservation.create({
      boatId: boat.id,
      organizationId,
      clientId: customer.id,
      status: 'confirmed',
      startsAt: DateTime.now().plus({ days: 3 }),
      endsAt: DateTime.now().plus({ days: 6 }),
      clientName: customer.fullName,
      totalPrice: '300.00',
    })
  }

  return { user, organization, priced, unpriced, customer }
}

test.group('Reservation currency (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('fleet, boat and client pages serve the currency of each reservation', async ({
    client,
    assert,
  }) => {
    const { user, priced, unpriced, customer } = await setup()
    const expected = { [priced.id]: 'GBP', [unpriced.id]: 'USD' }

    for (const url of ['/reservations', `/clients/${customer.id}`]) {
      const response = await client.get(url).loginAs(user).withInertia()
      const { reservations } = response.inertiaProps as { reservations: BoatReservationRow[] }
      assert.deepEqual(
        Object.fromEntries(reservations.map((r) => [r.boatId, r.currency])),
        expected,
        url
      )
    }

    for (const [boatId, currency] of Object.entries(expected)) {
      const response = await client.get(`/boats/${boatId}/reservations`).loginAs(user).withInertia()
      const { reservations } = response.inertiaProps as { reservations: BoatReservationRow[] }
      assert.deepEqual(
        reservations.map((r) => r.currency),
        [currency]
      )
    }
  })

  test('an unformattable legacy pricing currency falls back to the organization', async ({
    client,
    assert,
  }) => {
    const { user, priced } = await setup()
    // Écrite avant #627, quand le validateur acceptait trois caractères quelconques.
    await BoatPricing.query().where('boatId', priced.id).update({ currency: '123' })

    const response = await client.get('/reservations').loginAs(user).withInertia()
    const { reservations } = response.inertiaProps as { reservations: BoatReservationRow[] }
    assert.deepEqual(
      reservations.map((r) => r.currency),
      ['USD', 'USD']
    )
  })

  test('GET /api/v1/reservations exposes the currency', async ({ client, assert }) => {
    const { user, organization, priced, unpriced } = await setup()
    const service = await app.container.make(ApiTokenService)
    const { secret } = await service.create(organization, user, {
      name: 'Intégration',
      scopes: ['read:reservations'],
      expiresInDays: null,
    })

    const response = await client
      .get('/api/v1/reservations')
      .header('Authorization', `Bearer ${secret}`)

    response.assertStatus(200)
    const data = response.body().data as BoatReservationRow[]
    assert.deepEqual(Object.fromEntries(data.map((r) => [r.boatId, r.currency])), {
      [priced.id]: 'GBP',
      [unpriced.id]: 'USD',
    })
  })
})
