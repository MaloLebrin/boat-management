import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatGenericEquipmentFactory } from '#database/factories/boat_generic_equipment_factory'
import { BoatSafetyEquipmentFactory } from '#database/factories/boat_safety_equipment_factory'
import { createAdminUser, createBoatOwnerUser, createMechanicUser } from '#tests/functional/helpers'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import { DateTime } from 'luxon'

const PURCHASE_CASES = [
  {
    kind: 'generic',
    path: 'generic-equipment',
    prop: 'genericEquipment',
    base: { category: 'navigation', name: 'GPS' },
    seed: (boatId: number, purchase: PurchaseColumns) =>
      BoatGenericEquipmentFactory.merge({ boatId, ...purchase }).create(),
    find: (id: number): Promise<StoredPurchase> => BoatGenericEquipment.findOrFail(id),
    rows: (boatId: number): Promise<StoredPurchase[]> =>
      BoatGenericEquipment.query().where('boat_id', boatId).exec(),
  },
  {
    kind: 'safety',
    path: 'safety-equipment',
    prop: 'safetyEquipment',
    base: { equipmentType: 'life_jacket' },
    seed: (boatId: number, purchase: PurchaseColumns) =>
      BoatSafetyEquipmentFactory.merge({ boatId, ...purchase }).create(),
    find: (id: number): Promise<StoredPurchase> => BoatSafetyEquipment.findOrFail(id),
    rows: (boatId: number): Promise<StoredPurchase[]> =>
      BoatSafetyEquipment.query().where('boat_id', boatId).exec(),
  },
] as const

interface PurchaseColumns {
  purchasePrice: string | null
  purchasedAt: DateTime | null
}

type StoredPurchase = PurchaseColumns & { notes: string | null }

type PurchaseCase = (typeof PURCHASE_CASES)[number]

async function seedPurchased(equipment: PurchaseCase, purchase?: PurchaseColumns) {
  const user = await createAdminUser()
  const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
  const item = await equipment.seed(
    boat.id,
    purchase ?? { purchasePrice: '2450.50', purchasedAt: DateTime.fromISO('2024-03-15') }
  )
  return { user, boat, item, url: `/boats/${boat.id}/${equipment.path}/${item.id}` }
}

test.group('Generic and safety equipment purchase fields (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('boat page serves the purchase data to the edit form — {kind}')
    .with([...PURCHASE_CASES])
    .run(async ({ client, assert }, equipment) => {
      const { user, boat } = await seedPurchased(equipment)

      const response = await client.get(`/boats/${boat.id}`).loginAs(user).withInertia()

      response.assertStatus(200)
      const [props] = response.body().props.boat[equipment.prop]
      assert.strictEqual(props.purchasePrice, 2450.5)
      assert.strictEqual(props.purchasedAt, '2024-03-15')
    })

  test('boat page serves null without purchase data — {kind}')
    .with([...PURCHASE_CASES])
    .run(async ({ client, assert }, equipment) => {
      const { user, boat } = await seedPurchased(equipment, {
        purchasePrice: null,
        purchasedAt: null,
      })

      const response = await client.get(`/boats/${boat.id}`).loginAs(user).withInertia()

      response.assertStatus(200)
      const [props] = response.body().props.boat[equipment.prop]
      assert.isNull(props.purchasePrice)
      assert.isNull(props.purchasedAt)
    })

  test('mechanic and boat owner cannot open the page that carries the price — {kind}')
    .with([...PURCHASE_CASES])
    .run(async ({ client }, equipment) => {
      const { boat } = await seedPurchased(equipment)
      const mechanic = await createMechanicUser(boat.organizationId)
      const owner = await createBoatOwnerUser(boat.organizationId)
      await boat.related('owners').attach([owner.id])

      for (const user of [mechanic, owner]) {
        const response = await client.get(`/boats/${boat.id}`).loginAs(user).redirects(0)
        response.assertStatus(403)
      }
    })

  test('saving the edit form as served keeps the purchase data — {kind}, {purchasePrice}')
    .with(
      PURCHASE_CASES.flatMap((equipment) =>
        // Un article offert (prix nul) doit rester modifiable une fois prérempli.
        ['2450.50', '0.00'].map((purchasePrice) => ({ ...equipment, purchasePrice }))
      )
    )
    .run(async ({ client, assert }, { purchasePrice, ...equipment }) => {
      const { user, boat, item, url } = await seedPurchased(equipment as PurchaseCase, {
        purchasePrice,
        purchasedAt: DateTime.fromISO('2024-03-15'),
      })
      const page = await client.get(`/boats/${boat.id}`).loginAs(user).withInertia()
      const [props] = page.body().props.boat[equipment.prop]

      // Comme les formulaires : une valeur absente part en chaîne vide.
      const response = await client
        .put(url)
        .form({
          ...equipment.base,
          notes: 'Révisé',
          purchasePrice: String(props.purchasePrice ?? ''),
          purchasedAt: props.purchasedAt ?? '',
        })
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      const stored = await equipment.find(item.id)
      assert.equal(stored.notes, 'Révisé')
      assert.equal(stored.purchasePrice, purchasePrice)
      assert.equal(stored.purchasedAt?.toISODate(), '2024-03-15')
    })

  test('PUT without the purchase fields leaves them unchanged — {kind}')
    .with([...PURCHASE_CASES])
    .run(async ({ client, assert }, equipment) => {
      const { user, item, url } = await seedPurchased(equipment)

      const response = await client
        .put(url)
        .form({ ...equipment.base, notes: 'Révisé' })
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      const stored = await equipment.find(item.id)
      assert.equal(stored.notes, 'Révisé')
      assert.equal(stored.purchasePrice, '2450.50')
      assert.equal(stored.purchasedAt?.toISODate(), '2024-03-15')
    })

  test('PUT with emptied purchase fields clears them — {kind}')
    .with([...PURCHASE_CASES])
    .run(async ({ client, assert }, equipment) => {
      const { user, item, url } = await seedPurchased(equipment)

      const response = await client
        .put(url)
        .form({ ...equipment.base, purchasePrice: '', purchasedAt: '' })
        .loginAs(user)
        .redirects(0)

      response.assertStatus(302)
      const stored = await equipment.find(item.id)
      assert.isNull(stored.purchasePrice)
      assert.isNull(stored.purchasedAt)
    })

  test('invalid {field} = {value} is rejected on create and update — {kind}')
    .with(
      PURCHASE_CASES.flatMap((equipment) =>
        [
          { field: 'purchasePrice', value: '-5' },
          { field: 'purchasePrice', value: '3.145' },
          // Une unité au-dessus de ce que tient `decimal(10, 2)`.
          { field: 'purchasePrice', value: '100000000' },
          { field: 'purchasedAt', value: 'nimporte' },
          { field: 'purchasedAt', value: '2024-02-31' },
        ].map((invalid) => ({ ...equipment, ...invalid }))
      )
    )
    .run(async ({ client, assert }, { field, value, ...equipment }) => {
      const { user, boat, item, url } = await seedPurchased(equipment as PurchaseCase)
      const body = { ...equipment.base, [field]: value }

      const updated = await client.put(url).form(body).loginAs(user).redirects(0)
      updated.assertStatus(302)
      assert.property(updated.flashMessage('inputErrorsBag'), field)

      const created = await client
        .post(`/boats/${boat.id}/${equipment.path}`)
        .form(body)
        .loginAs(user)
        .redirects(0)
      created.assertStatus(302)
      assert.property(created.flashMessage('inputErrorsBag'), field)

      assert.lengthOf(await equipment.rows(boat.id), 1)
      const stored = await equipment.find(item.id)
      assert.equal(stored.purchasePrice, '2450.50')
      assert.equal(stored.purchasedAt?.toISODate(), '2024-03-15')
    })
})
