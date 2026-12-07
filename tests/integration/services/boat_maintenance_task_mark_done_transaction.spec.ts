import { test } from '@japa/runner'
import emitter from '@adonisjs/core/services/emitter'
import { DateTime } from 'luxon'
import BoatMaintenanceTaskService from '#services/boat_maintenance_task_service'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import OwnerBoatChanged from '#events/owner_boat_changed'
import { UserFactory } from '#database/factories/user_factory'
import { BoatFactory } from '#database/factories/boat_factory'

/**
 * `markDone` est tout ou rien (#1060).
 *
 * La clôture d'une tâche récurrente fait deux écritures — la tâche passe à
 * `done`, l'occurrence suivante est créée — et émet `OwnerBoatChanged`. Sans
 * transaction, un échec de la seconde écriture laissait une tâche close sans
 * suite, et l'événement était déjà parti.
 *
 * L'échec est injecté par un hook `before:create` du modèle, limité au titre
 * du test : c'est exactement le point où la seconde écriture a lieu.
 */

const FAILING_TITLE = 'Vidange — échec injecté (#1060)'

async function failNextOccurrence(task: BoatMaintenanceTask) {
  if (task.title === FAILING_TITLE) throw new Error('next occurrence failed')
}

async function seedRecurringTask(title: string) {
  const user = await UserFactory.with('organization').create()
  const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
  const task = await BoatMaintenanceTask.create({
    boatId: boat.id,
    subject: 'hull',
    title,
    status: 'open',
    dueAt: DateTime.fromISO('2026-01-01'),
    recurrenceIntervalMonths: 12,
  })
  return { user, boat, task }
}

test.group('BoatMaintenanceTaskService.markDone — transaction (#1060)', (group) => {
  group.each.teardown(() => emitter.restore())

  test('a failure while creating the next occurrence leaves the task open and emits nothing', async ({
    assert,
    cleanup,
  }) => {
    const { user, boat, task } = await seedRecurringTask(FAILING_TITLE)
    const events = emitter.fake([OwnerBoatChanged])
    // Posé après le seed : le hook ne doit faire échouer que l'occurrence suivante.
    BoatMaintenanceTask.before('create', failNextOccurrence)
    cleanup(() => {
      BoatMaintenanceTask.$hooks.remove('before:create', failNextOccurrence)
    })

    await assert.rejects(
      () =>
        new BoatMaintenanceTaskService().markDone(user, boat, task.id, { doneAt: '2026-03-10' }),
      'next occurrence failed'
    )

    const tasks = await BoatMaintenanceTask.query().where('boatId', boat.id)
    assert.lengthOf(tasks, 1)
    assert.equal(tasks[0].status, 'open')
    assert.isNull(tasks[0].doneAt)
    events.assertNotEmitted(OwnerBoatChanged)
  })

  test('a successful completion writes both rows and emits the event once', async ({ assert }) => {
    const { user, boat, task } = await seedRecurringTask('Vidange annuelle')
    const events = emitter.fake([OwnerBoatChanged])

    const result = await new BoatMaintenanceTaskService().markDone(user, boat, task.id, {
      doneAt: '2026-03-10',
    })

    assert.isTrue(result.completed)
    const tasks = await BoatMaintenanceTask.query().where('boatId', boat.id).orderBy('id', 'asc')
    assert.deepEqual(
      tasks.map((row) => row.status),
      ['done', 'open']
    )
    events.assertEmittedCount(OwnerBoatChanged, 1)
  })

  test('a second call on a closed task creates no further occurrence and emits nothing', async ({
    assert,
  }) => {
    const { user, boat, task } = await seedRecurringTask('Vidange semestrielle')
    const svc = new BoatMaintenanceTaskService()
    await svc.markDone(user, boat, task.id, { doneAt: '2026-03-10' })
    const events = emitter.fake([OwnerBoatChanged])

    const replay = await svc.markDone(user, boat, task.id, { doneAt: '2026-03-10' })

    assert.isFalse(replay.completed)
    const tasks = await BoatMaintenanceTask.query().where('boatId', boat.id)
    assert.lengthOf(tasks, 2)
    events.assertNotEmitted(OwnerBoatChanged)
  })

  test('a failing event dispatch after commit does not fail the completion', async ({
    assert,
    cleanup,
  }) => {
    const { user, boat, task } = await seedRecurringTask('Vidange trimestrielle')
    const original = OwnerBoatChanged.dispatch
    OwnerBoatChanged.dispatch = (async () => {
      throw new Error('listener down')
    }) as unknown as typeof OwnerBoatChanged.dispatch
    cleanup(() => {
      OwnerBoatChanged.dispatch = original
    })

    const result = await new BoatMaintenanceTaskService().markDone(user, boat, task.id, {
      doneAt: '2026-03-10',
    })

    assert.isTrue(result.completed)
    const tasks = await BoatMaintenanceTask.query().where('boatId', boat.id).orderBy('id', 'asc')
    assert.deepEqual(
      tasks.map((row) => row.status),
      ['done', 'open']
    )
  })
})
