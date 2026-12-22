import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatSafetyEquipmentFactory } from '#database/factories/boat_safety_equipment_factory'
import { createAdminUser } from '#tests/functional/helpers'

test.group('Maintenance events (functional)', (group) => {
  group.each.setup(() => truncateDb())

  test('POST /boats/:id/maintenance creates an event', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    await client.post(`/boats/${boat.id}/maintenance`).loginAs(user).form({
      subject: 'boat',
      title: 'Antifouling',
      performedAt: '2025-05-01',
    })

    const event = await BoatMaintenanceEvent.query()
      .where('boatId', boat.id)
      .where('title', 'Antifouling')
      .first()
    assert.isNotNull(event)
    assert.equal(event!.subject, 'boat')
  })

  test('POST /boats/:id/maintenance does not create event when title is missing', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    await client.post(`/boats/${boat.id}/maintenance`).loginAs(user).form({
      subject: 'boat',
      performedAt: '2025-05-01',
    })

    const count = await BoatMaintenanceEvent.query().where('boatId', boat.id).count('* as total')
    assert.equal(Number(count[0].$extras.total), 0)
  })

  test('DELETE /boats/:id/maintenance/:eventId deletes the event', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    await client.post(`/boats/${boat.id}/maintenance`).loginAs(user).form({
      subject: 'boat',
      title: 'Antifouling to delete',
      performedAt: '2025-05-01',
    })

    const event = await BoatMaintenanceEvent.query().where('boatId', boat.id).firstOrFail()

    await client.delete(`/boats/${boat.id}/maintenance/${event.id}`).loginAs(user)

    const found = await BoatMaintenanceEvent.find(event.id)
    assert.isNull(found)
  })

  test('POST /boats/:id/maintenance with safety subject and valid equipment creates event', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const equipment = await BoatSafetyEquipmentFactory.merge({ boatId: boat.id }).create()

    await client.post(`/boats/${boat.id}/maintenance`).loginAs(user).form({
      subject: 'safety',
      title: 'Vérification gilets de sauvetage',
      performedAt: '2025-06-01',
      boatSafetyEquipmentId: equipment.id,
    })

    const event = await BoatMaintenanceEvent.query()
      .where('boatId', boat.id)
      .where('boatSafetyEquipmentId', equipment.id)
      .first()
    assert.isNotNull(event)
    assert.equal(event!.subject, 'safety')
  })

  test('POST /boats/:id/maintenance with safety equipment from another boat does not create event', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const otherBoat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const foreignEquipment = await BoatSafetyEquipmentFactory.merge({
      boatId: otherBoat.id,
    }).create()

    await client.post(`/boats/${boat.id}/maintenance`).loginAs(user).form({
      subject: 'safety',
      title: 'Tentative invalide',
      performedAt: '2025-06-01',
      boatSafetyEquipmentId: foreignEquipment.id,
    })

    const count = await BoatMaintenanceEvent.query().where('boatId', boat.id).count('* as total')
    assert.equal(Number(count[0].$extras.total), 0)
  })

  test('POST /boats/:id/maintenance engine sans libellé ni moteur flashe un message traduit (#1187)', async ({
    client,
    assert,
  }) => {
    const user = await createAdminUser()
    user.locale = 'en'
    await user.save()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/maintenance`)
      .loginAs(user)
      .form({ subject: 'engine', title: 'Vidange', performedAt: '2025-06-01' })
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', `/boats/${boat.id}`)
    response.assertFlashMessage('error', 'A label is required for engine maintenance.')

    const count = await BoatMaintenanceEvent.query().where('boatId', boat.id).count('* as total')
    assert.equal(Number(count[0].$extras.total), 0)
  })

  test('POST /boats/:id/maintenance engine sans libellé : message FR pour un utilisateur FR (#1187)', async ({
    client,
  }) => {
    const user = await createAdminUser()
    user.locale = 'fr'
    await user.save()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/maintenance`)
      .loginAs(user)
      .form({ subject: 'engine', title: 'Vidange', performedAt: '2025-06-01' })
      .redirects(0)

    response.assertFlashMessage('error', 'Un libellé est requis pour la maintenance moteur.')
  })

  test('POST /boats/:id/maintenance safety avec équipement d’un autre bateau flashe un message traduit (#1187)', async ({
    client,
  }) => {
    const user = await createAdminUser()
    user.locale = 'en'
    await user.save()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const otherBoat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const foreignEquipment = await BoatSafetyEquipmentFactory.merge({
      boatId: otherBoat.id,
    }).create()

    const response = await client
      .post(`/boats/${boat.id}/maintenance`)
      .loginAs(user)
      .form({
        subject: 'safety',
        title: 'Tentative invalide',
        performedAt: '2025-06-01',
        boatSafetyEquipmentId: foreignEquipment.id,
      })
      .redirects(0)

    response.assertFlashMessage('error', 'This safety equipment does not belong to this boat.')
  })

  test('POST /boats/:id/maintenance requires authentication', async ({ client, assert }) => {
    const user = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await client
      .post(`/boats/${boat.id}/maintenance`)
      .form({
        subject: 'boat',
        title: 'Unauthorized',
        performedAt: '2025-05-01',
      })
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/login')

    const count = await BoatMaintenanceEvent.query().where('boatId', boat.id).count('* as total')
    assert.equal(Number(count[0].$extras.total), 0)
  })
})
