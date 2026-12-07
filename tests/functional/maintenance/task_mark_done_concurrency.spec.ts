import { test } from '@japa/runner'
import emitter from '@adonisjs/core/services/emitter'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import BoatMaintenanceTaskService from '#services/boat_maintenance_task_service'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import OwnerBoatChanged from '#events/owner_boat_changed'
import { BoatFactory } from '#database/factories/boat_factory'
import { createAdminUser } from '#tests/functional/helpers'

/**
 * Double envoi de « Marquer comme fait » (#1060).
 *
 * Deux appels simultanés (double-clic, rejeu de la file hors-ligne) lisaient
 * tous deux la tâche `open` et créaient chacun l'occurrence suivante. Le
 * verrou `FOR UPDATE` fait attendre le second, qui relit la tâche `done`.
 *
 * Ce test vit dans la suite `functional` et non `integration` : il lui faut
 * deux vraies connexions. La transaction globale de `integration` n'en a
 * qu'une, où un verrou de ligne ne bloque rien.
 */
test.group('markDone — double envoi simultané (#1060)', (group) => {
  group.each.setup(() => truncateDb())

  test('two concurrent calls create a single next occurrence and emit once', async ({
    assert,
    cleanup,
  }) => {
    const events = emitter.fake([OwnerBoatChanged])
    cleanup(() => emitter.restore())

    const admin = await createAdminUser()
    const boat = await BoatFactory.merge({ organizationId: admin.organizationId! }).create()
    const task = await BoatMaintenanceTask.create({
      boatId: boat.id,
      subject: 'hull',
      title: 'Carénage',
      status: 'open',
      dueAt: DateTime.fromISO('2026-01-01'),
      recurrenceIntervalMonths: 12,
    })
    const svc = new BoatMaintenanceTaskService()

    const outcomes = await Promise.all([
      svc.markDone(admin, boat, task.id, { doneAt: '2026-03-10' }),
      svc.markDone(admin, boat, task.id, { doneAt: '2026-03-10' }),
    ])

    assert.deepEqual(outcomes.map((outcome) => outcome.completed).sort(), [false, true])
    const tasks = await BoatMaintenanceTask.query().where('boatId', boat.id).orderBy('id', 'asc')
    assert.deepEqual(
      tasks.map((row) => row.status),
      ['done', 'open']
    )
    events.assertEmittedCount(OwnerBoatChanged, 1)
  })
})
