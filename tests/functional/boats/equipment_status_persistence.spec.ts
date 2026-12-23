import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { createAdminUser } from '#tests/functional/helpers'
import BoatEngine from '#models/boat_engine'
import BoatSail from '#models/boat_sail'
import BoatRig from '#models/boat_rig'

test.group('Equipment status persistence (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('equipment status persists on create and update for engine, sail and rig', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    // Moteur : création avec un statut explicite.
    const storeEngine = await client
      .post(`/boats/${boat.id}/engines`)
      .form({ kind: 'outboard', status: 'in_maintenance' })
      .loginAs(user)
      .redirects(0)
    storeEngine.assertStatus(302)

    const engine = await BoatEngine.query().where('boatId', boat.id).firstOrFail()
    assert.equal(engine.status, 'in_maintenance')

    // Moteur : modification avec un nouveau statut.
    const updateEngine = await client
      .put(`/boats/${boat.id}/engines/${engine.id}`)
      .form({ kind: 'outboard', status: 'out_of_service' })
      .loginAs(user)
      .redirects(0)
    updateEngine.assertStatus(302)

    await engine.refresh()
    assert.equal(engine.status, 'out_of_service')

    // Moteur : modification sans `status` laisse le statut inchangé.
    const updateEngineNoStatus = await client
      .put(`/boats/${boat.id}/engines/${engine.id}`)
      .form({ kind: 'outboard' })
      .loginAs(user)
      .redirects(0)
    updateEngineNoStatus.assertStatus(302)

    await engine.refresh()
    assert.equal(engine.status, 'out_of_service')

    // Voile : création avec un statut explicite.
    const storeSail = await client
      .post(`/boats/${boat.id}/sails`)
      .form({ sailType: 'main', status: 'in_maintenance' })
      .loginAs(user)
      .redirects(0)
    storeSail.assertStatus(302)

    const sail = await BoatSail.query().where('boatId', boat.id).firstOrFail()
    assert.equal(sail.status, 'in_maintenance')

    // Voile : modification avec un nouveau statut.
    const updateSail = await client
      .put(`/boats/${boat.id}/sails/${sail.id}`)
      .form({ sailType: 'main', status: 'retired' })
      .loginAs(user)
      .redirects(0)
    updateSail.assertStatus(302)

    await sail.refresh()
    assert.equal(sail.status, 'retired')

    // Voile : modification sans `status` laisse le statut inchangé.
    const updateSailNoStatus = await client
      .put(`/boats/${boat.id}/sails/${sail.id}`)
      .form({ sailType: 'main' })
      .loginAs(user)
      .redirects(0)
    updateSailNoStatus.assertStatus(302)

    await sail.refresh()
    assert.equal(sail.status, 'retired')

    // Gréement : création (PUT, upsert) avec un statut explicite.
    const storeRig = await client
      .put(`/boats/${boat.id}/rig`)
      .form({ rigType: 'sloop', status: 'in_maintenance' })
      .loginAs(user)
      .redirects(0)
    storeRig.assertStatus(302)

    const rig = await BoatRig.query().where('boatId', boat.id).firstOrFail()
    assert.equal(rig.status, 'in_maintenance')

    // Gréement : modification avec un nouveau statut.
    const updateRig = await client
      .put(`/boats/${boat.id}/rig`)
      .form({ rigType: 'sloop', status: 'out_of_service' })
      .loginAs(user)
      .redirects(0)
    updateRig.assertStatus(302)

    await rig.refresh()
    assert.equal(rig.status, 'out_of_service')

    // Gréement : modification sans `status` laisse le statut inchangé.
    const updateRigNoStatus = await client
      .put(`/boats/${boat.id}/rig`)
      .form({ rigType: 'sloop' })
      .loginAs(user)
      .redirects(0)
    updateRigNoStatus.assertStatus(302)

    await rig.refresh()
    assert.equal(rig.status, 'out_of_service')
  })
})
