import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatEngine from '#models/boat_engine'
import BoatRig from '#models/boat_rig'
import BoatSail from '#models/boat_sail'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatEngineFactory } from '#database/factories/boat_engine_factory'
import { BoatRigFactory } from '#database/factories/boat_rig_factory'
import { BoatSailFactory } from '#database/factories/boat_sail_factory'
import { createAdminUser } from '#tests/functional/helpers'

/**
 * Statut posté par les formulaires d'ajout et de modification (#1256).
 *
 * Un statut absent n'a pas le même sens dans les deux cas : valeur par défaut à
 * la création, statut inchangé à la modification.
 */
const EQUIPMENTS = [
  {
    name: 'moteur',
    form: { kind: 'inboard' },
    model: BoatEngine,
    createRequest: (boatId: number) => ({ method: 'post', url: `/boats/${boatId}/engines` }),
    updateUrl: (boatId: number, id: number) => `/boats/${boatId}/engines/${id}`,
    prop: 'engine',
    seed: (boatId: number) =>
      BoatEngineFactory.merge({ boatId, status: 'in_maintenance' }).create(),
  },
  {
    name: 'voile',
    form: { sailType: 'main' },
    model: BoatSail,
    createRequest: (boatId: number) => ({ method: 'post', url: `/boats/${boatId}/sails` }),
    updateUrl: (boatId: number, id: number) => `/boats/${boatId}/sails/${id}`,
    prop: 'sail',
    seed: (boatId: number) => BoatSailFactory.merge({ boatId, status: 'in_maintenance' }).create(),
  },
  {
    name: 'gréement',
    form: { rigType: 'sloop' },
    model: BoatRig,
    // Un seul gréement par bateau : la même route crée et modifie.
    createRequest: (boatId: number) => ({ method: 'put', url: `/boats/${boatId}/rig` }),
    updateUrl: (boatId: number) => `/boats/${boatId}/rig`,
    prop: 'rig',
    seed: (boatId: number) => BoatRigFactory.merge({ boatId, status: 'in_maintenance' }).create(),
  },
] as const

for (const equipment of EQUIPMENTS) {
  test.group(`Statut du formulaire — ${equipment.name}`, (group) => {
    group.each.setup(() => truncateDb())

    async function setup() {
      const user = await createAdminUser()
      const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
      return { user, boat }
    }

    test('la création enregistre le statut choisi', async ({ client, assert }) => {
      const { user, boat } = await setup()
      const { method, url } = equipment.createRequest(boat.id)

      const response = await client
        .request(url, method)
        .loginAs(user)
        .form({ ...equipment.form, status: 'in_maintenance' })
        .redirects(0)

      response.assertStatus(302)
      const created = await equipment.model.findByOrFail('boatId', boat.id)
      assert.equal(created.status, 'in_maintenance')
    })

    test('la création sans statut donne « operational »', async ({ client, assert }) => {
      const { user, boat } = await setup()
      const { method, url } = equipment.createRequest(boat.id)

      const response = await client
        .request(url, method)
        .loginAs(user)
        .form(equipment.form)
        .redirects(0)

      response.assertStatus(302)
      const created = await equipment.model.findByOrFail('boatId', boat.id)
      assert.equal(created.status, 'operational')
    })

    test('la modification enregistre le statut choisi', async ({ client, assert }) => {
      const { user, boat } = await setup()
      const { id } = await equipment.seed(boat.id)

      const response = await client
        .put(equipment.updateUrl(boat.id, id))
        .loginAs(user)
        .form({ ...equipment.form, status: 'out_of_service' })
        .redirects(0)

      response.assertStatus(302)
      const updated = await equipment.model.findOrFail(id)
      assert.equal(updated.status, 'out_of_service')
    })

    test('la modification sans statut le laisse inchangé', async ({ client, assert }) => {
      const { user, boat } = await setup()
      const { id } = await equipment.seed(boat.id)

      const response = await client
        .put(equipment.updateUrl(boat.id, id))
        .loginAs(user)
        .form(equipment.form)
        .redirects(0)

      response.assertStatus(302)
      const updated = await equipment.model.findOrFail(id)
      assert.equal(updated.status, 'in_maintenance')
    })

    // Sans cette prop, le formulaire retomberait sur « operational » et
    // l'enregistrement remettrait l'équipement en service.
    test('la page de modification reçoit le statut actuel', async ({ client, assert }) => {
      const { user, boat } = await setup()
      const { id } = await equipment.seed(boat.id)

      const response = await client
        .get(`${equipment.updateUrl(boat.id, id)}/edit`)
        .loginAs(user)
        .withInertia()

      response.assertStatus(200)
      const props = response.inertiaProps as Record<string, { status: string }>
      assert.equal(props[equipment.prop].status, 'in_maintenance')
    })
  })
}
