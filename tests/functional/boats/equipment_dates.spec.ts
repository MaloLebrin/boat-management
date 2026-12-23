import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { createAdminUser } from '#tests/functional/helpers'
import { inertiaErrors } from '#tests/support/validation'
import type Boat from '#models/boat'
import BoatEngine from '#models/boat_engine'
import BoatEnginePart from '#models/boat_engine_part'
import BoatGenericEquipment from '#models/boat_generic_equipment'
import BoatRig from '#models/boat_rig'
import BoatSafetyEquipment from '#models/boat_safety_equipment'
import BoatSail from '#models/boat_sail'
import type { DateTime } from 'luxon'

interface EquipmentCase {
  name: string
  field: 'manufacturedAt' | 'purchasedAt'
  /** Champs obligatoires du formulaire. */
  form: Record<string, string>
  /** URL d'ajout ; le gréement s'ajoute et se modifie par le même `PUT`. */
  createUrl: (boat: Boat, engineId: number) => string
  updateUrl: (boat: Boat, engineId: number, id: number) => string
  createMethod: 'post' | 'put'
  /** Équipements créés par le test, sans le moteur support des pièces. */
  rows: (boat: Boat, engineId: number) => Promise<{ id: number; date: DateTime | null }[]>
}

const CASES: EquipmentCase[] = [
  {
    name: 'engine',
    field: 'manufacturedAt',
    form: { kind: 'outboard' },
    createMethod: 'post',
    createUrl: (boat) => `/boats/${boat.id}/engines`,
    updateUrl: (boat, _engineId, id) => `/boats/${boat.id}/engines/${id}`,
    rows: async (boat, engineId) => {
      const rows = await BoatEngine.query().where('boat_id', boat.id).whereNot('id', engineId)
      return rows.map((e) => ({
        id: e.id,
        date: e.manufacturedAt,
      }))
    },
  },
  {
    name: 'sail',
    field: 'manufacturedAt',
    form: { sailType: 'genoa' },
    createMethod: 'post',
    createUrl: (boat) => `/boats/${boat.id}/sails`,
    updateUrl: (boat, _engineId, id) => `/boats/${boat.id}/sails/${id}`,
    rows: async (boat) => {
      const rows = await BoatSail.query().where('boat_id', boat.id)
      return rows.map((s) => ({
        id: s.id,
        date: s.manufacturedAt,
      }))
    },
  },
  {
    name: 'rig',
    field: 'manufacturedAt',
    form: { rigType: 'sloop' },
    createMethod: 'put',
    createUrl: (boat) => `/boats/${boat.id}/rig`,
    updateUrl: (boat) => `/boats/${boat.id}/rig`,
    rows: async (boat) => {
      const rows = await BoatRig.query().where('boat_id', boat.id)
      return rows.map((r) => ({
        id: r.id,
        date: r.manufacturedAt,
      }))
    },
  },
  {
    name: 'generic equipment',
    field: 'purchasedAt',
    form: { category: 'navigation', name: 'GPS' },
    createMethod: 'post',
    createUrl: (boat) => `/boats/${boat.id}/generic-equipment`,
    updateUrl: (boat, _engineId, id) => `/boats/${boat.id}/generic-equipment/${id}`,
    rows: async (boat) => {
      const rows = await BoatGenericEquipment.query().where('boat_id', boat.id)
      return rows.map((i) => ({
        id: i.id,
        date: i.purchasedAt,
      }))
    },
  },
  {
    name: 'safety equipment',
    field: 'purchasedAt',
    form: { equipmentType: 'life_jacket' },
    createMethod: 'post',
    createUrl: (boat) => `/boats/${boat.id}/safety-equipment`,
    updateUrl: (boat, _engineId, id) => `/boats/${boat.id}/safety-equipment/${id}`,
    rows: async (boat) => {
      const rows = await BoatSafetyEquipment.query().where('boat_id', boat.id)
      return rows.map((i) => ({
        id: i.id,
        date: i.purchasedAt,
      }))
    },
  },
  {
    name: 'engine part',
    field: 'purchasedAt',
    form: { designation: 'Oil Filter' },
    createMethod: 'post',
    createUrl: (boat, engineId) => `/boats/${boat.id}/engines/${engineId}/parts`,
    updateUrl: (boat, engineId, id) => `/boats/${boat.id}/engines/${engineId}/parts/${id}`,
    rows: async (_boat, engineId) => {
      const rows = await BoatEnginePart.query().where('boat_engine_id', engineId)
      return rows.map((p) => ({
        id: p.id,
        date: p.purchasedAt,
      }))
    },
  },
]

test.group('Equipment dates validation (functional)', (group) => {
  group.each.setup(() => truncateDb())

  async function seed() {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const engine = await BoatEngineFactory.merge({ boatId: boat.id }).create()
    return { user, boat, engineId: engine.id }
  }

  test('{name}: an invalid date is refused on creation')
    .with(CASES)
    .run(async ({ client, assert }, c) => {
      const { user, boat, engineId } = await seed()

      for (const value of ['nimporte', '2024-02-31']) {
        const response = await client[c.createMethod](c.createUrl(boat, engineId))
          .form({ ...c.form, [c.field]: value })
          .loginAs(user)
          .redirects(0)

        response.assertStatus(302)
        assert.property(response.flashMessage('inputErrorsBag'), c.field)
      }
      assert.lengthOf(await c.rows(boat, engineId), 0)
    })

  test('the error names the field in French', async ({ client, assert }) => {
    const { user, boat } = await seed()

    const response = await client
      .put(`/boats/${boat.id}/rig`)
      .header('Accept-Language', 'fr')
      .form({ rigType: 'sloop', manufacturedAt: 'nimporte' })
      .loginAs(user)
      .redirects(0)

    assert.deepEqual(inertiaErrors(response).manufacturedAt, [
      'Le champ date de fabrication doit être une date valide.',
    ])
  })

  test('{name}: a valid date is stored, an invalid one keeps it, an empty one clears it')
    .with(CASES)
    .run(async ({ client, assert }, c) => {
      const { user, boat, engineId } = await seed()

      const created = await client[c.createMethod](c.createUrl(boat, engineId))
        .form({ ...c.form, [c.field]: '2024-03-15' })
        .loginAs(user)
        .redirects(0)
      created.assertStatus(302)

      const [row] = await c.rows(boat, engineId)
      assert.equal(row.date?.toISODate(), '2024-03-15')

      const submit = (value: string) =>
        client
          .put(c.updateUrl(boat, engineId, row.id))
          .form({ ...c.form, [c.field]: value })
          .loginAs(user)
          .redirects(0)

      const refused = await submit('nimporte')
      refused.assertStatus(302)
      assert.property(refused.flashMessage('inputErrorsBag'), c.field)
      const [kept] = await c.rows(boat, engineId)
      assert.equal(kept.date?.toISODate(), '2024-03-15')

      const cleared = await submit('')
      cleared.assertStatus(302)
      const [emptied] = await c.rows(boat, engineId)
      assert.isNull(emptied.date)
    })
})
