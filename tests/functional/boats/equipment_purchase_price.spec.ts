import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatSailFactory } from '#database/factories/boat_sail_factory'
import { createAdminUser } from '#tests/functional/helpers'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import BoatEnginePart from '#models/boat_engine_part'
import BoatSail from '#models/boat_sail'
import { DateTime } from 'luxon'

test.group('Equipment purchasePrice validation (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('POST safety-equipment rejects a negative purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/safety-equipment`)
      .form({ equipmentType: 'life_jacket', purchasePrice: '-500' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const items = await BoatSafetyEquipment.query().where('boat_id', boat.id)
    assert.lengthOf(items, 0)
  })

  test('POST safety-equipment rejects a non-numeric purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/safety-equipment`)
      .form({ equipmentType: 'life_jacket', purchasePrice: 'abc' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const items = await BoatSafetyEquipment.query().where('boat_id', boat.id)
    assert.lengthOf(items, 0)
  })

  test('POST safety-equipment accepts a valid purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/safety-equipment`)
      .form({ equipmentType: 'life_jacket', purchasePrice: '129.99' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const items = await BoatSafetyEquipment.query().where('boat_id', boat.id)
    assert.lengthOf(items, 1)
    assert.equal(Number.parseFloat(items[0].purchasePrice!), 129.99)
  })

  test('POST generic-equipment rejects a negative purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/generic-equipment`)
      .form({ category: 'navigation', name: 'GPS', purchasePrice: '-10' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const items = await BoatGenericEquipment.query().where('boat_id', boat.id)
    assert.lengthOf(items, 0)
  })

  test('POST generic-equipment rejects a malformed decimal purchasePrice', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/generic-equipment`)
      .form({ category: 'navigation', name: 'GPS', purchasePrice: '3.14.15' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const items = await BoatGenericEquipment.query().where('boat_id', boat.id)
    assert.lengthOf(items, 0)
  })

  test('POST generic-equipment accepts a valid purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/generic-equipment`)
      .form({ category: 'navigation', name: 'GPS', purchasePrice: '250.5' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const items = await BoatGenericEquipment.query().where('boat_id', boat.id)
    assert.lengthOf(items, 1)
    assert.equal(Number.parseFloat(items[0].purchasePrice!), 250.5)
  })

  test('POST engine part rejects a negative purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    boat.$extras = {}
    await boat.load('engines')
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

    const response = await client
      .post(`/boats/${boat.id}/engines/${engine.id}/parts`)
      .form({ designation: 'Oil Filter', purchasePrice: '-35' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const parts = await BoatEnginePart.query().where('boat_engine_id', engine.id)
    assert.lengthOf(parts, 0)
  })

  test('POST engine part rejects a non-numeric purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    boat.$extras = {}
    await boat.load('engines')
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

    const response = await client
      .post(`/boats/${boat.id}/engines/${engine.id}/parts`)
      .form({ designation: 'Oil Filter', purchasePrice: 'free' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const parts = await BoatEnginePart.query().where('boat_engine_id', engine.id)
    assert.lengthOf(parts, 0)
  })

  test('POST engine part accepts a valid purchasePrice', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    boat.$extras = {}
    await boat.load('engines')
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()

    const response = await client
      .post(`/boats/${boat.id}/engines/${engine.id}/parts`)
      .form({ designation: 'Oil Filter', purchasePrice: '35.00' })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const parts = await BoatEnginePart.query().where('boat_engine_id', engine.id)
    assert.lengthOf(parts, 1)
    assert.equal(Number.parseFloat(parts[0].purchasePrice!), 35)
  })
})

test.group('Sail purchase fields on the edit form (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('GET sail edit provides purchasePrice as a number and purchasedAt as an ISO date', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const sail = await BoatSailFactory.merge({
      boatId: boat.id,
      purchasePrice: '2450.50',
      purchasedAt: DateTime.fromISO('2024-03-15'),
    }).create()

    const response = await client
      .get(`/boats/${boat.id}/sails/${sail.id}/edit`)
      .loginAs(user)
      .withInertia()

    response.assertStatus(200)
    const { sail: props } = response.body().props
    assert.strictEqual(props.purchasePrice, 2450.5)
    assert.strictEqual(props.purchasedAt, '2024-03-15')
  })

  test('GET sail edit provides null for a sail without purchase data', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const sail = await BoatSailFactory.merge({ boatId: boat.id }).create()

    const response = await client
      .get(`/boats/${boat.id}/sails/${sail.id}/edit`)
      .loginAs(user)
      .withInertia()

    response.assertStatus(200)
    const { sail: props } = response.body().props
    assert.isNull(props.purchasePrice)
    assert.isNull(props.purchasedAt)
  })

  test('saving the edit form as served keeps the purchase data', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const sail = await BoatSailFactory.merge({
      boatId: boat.id,
      purchasePrice: '2450.50',
      purchasedAt: DateTime.fromISO('2024-03-15'),
    }).create()

    const page = await client
      .get(`/boats/${boat.id}/sails/${sail.id}/edit`)
      .loginAs(user)
      .withInertia()
    const { sail: props } = page.body().props

    // Comme `BoatEquipmentSailFields.vue` : une valeur absente part en chaîne vide.
    const response = await client
      .put(`/boats/${boat.id}/sails/${sail.id}`)
      .form({
        sailType: props.sailType,
        notes: 'Révisée',
        purchasePrice: String(props.purchasePrice ?? ''),
        purchasedAt: props.purchasedAt ?? '',
      })
      .loginAs(user)
      .redirects(0)

    response.assertStatus(302)
    const updated = await BoatSail.findOrFail(sail.id)
    assert.equal(updated.notes, 'Révisée')
    assert.equal(Number(updated.purchasePrice), 2450.5)
    assert.equal(updated.purchasedAt?.toISODate(), '2024-03-15')
  })
})
