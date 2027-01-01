import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import AuditLog from '#models/audit_log'
import Client from '#models/client'
import DataExport from '#models/data_export'
import Notification from '#models/notification'
import OrganizationMembership from '#models/organization_membership'
import PendingImport from '#models/pending_import'
import type User from '#models/user'
import { BoatFactory } from '#database/factories/boat_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import CsvImportQueueService from '#services/csv_import_queue_service'
import DataExportService from '#services/data_export_service'
import FeatureFlagService from '#services/feature_flag_service'
import QueueDedupService from '#services/queue_dedup_service'
import { ADMIN_DATA_TRANSFERS_PATH as PATH } from '#shared/constants/admin'
import type { AdminDataTransferRefusal } from '#shared/types/admin'
import type { ClientImportRow } from '#shared/types/csv'
import {
  clientRow,
  createExport,
  createImport,
  createStalledExport,
  createStalledImport,
  insertLiveJob,
  SECRET,
} from '#tests/functional/admin/data_transfers_helpers'
import { createPlatformAdmin, journal } from '#tests/functional/admin/impersonation_helpers'
import { createInvoice } from '#tests/functional/exports/helpers'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Relance d'un import ou d'un export par le support (#1365). La queue `sync`
 * des tests joue le job pendant la requête : une relance réussie se lit donc
 * dans les données importées ou dans le fichier généré.
 */

const REFUSALS: Record<AdminDataTransferRefusal, string> = {
  notFound: 'This task no longer exists: it completed, expired or was replaced by the customer.',
  running: 'This task is running: wait for its result.',
  stateChanged: 'Its state changed in the meantime: this task cannot be retried.',
  jobInQueue: 'Its job is still in the queue: it will run as soon as the worker is back.',
  expired: 'This export has expired: the customer has to request a new one.',
  requesterUnavailable:
    'The requester left this organization, or is working in another one: it cannot be retried.',
  requesterNotAllowed:
    'The requester is suspended, or no longer has the rights for this operation: it cannot be retried.',
  boatUnavailable: 'The boat of this import is no longer available: it cannot be retried.',
  planLimit:
    "This organization's plan does not allow this operation, or its limit is reached: it cannot be retried.",
  featureDisabled: 'CSV import is turned off for this organization: it cannot be retried.',
  alreadyImported:
    'Some rows of this file have been entered or imported since: the customer has to run a new preview to avoid duplicates.',
  queueUnavailable: 'The queue did not respond: nothing was retried. Try again later.',
}

async function retry(client: ApiClient, admin: User, kind: 'imports' | 'exports', id: number) {
  const response = await client
    .post(`${PATH}/${kind}/${id}/retry`)
    .header('referer', PATH)
    .loginAs(admin)
    .redirects(0)
  response.assertStatus(302)
  response.assertHeader('location', PATH)
  return response
}

/** Clé laissée par le premier passage : sans libération, la relance serait écartée. */
async function settledKey(key: string) {
  const dedup = await app.container.make(QueueDedupService)
  await dedup.enqueueUnique({
    key,
    jobName: 'Job',
    queue: 'default',
    payload: {},
    dispatch: async () => {},
  })
  await dedup.markCompleted(key)
}

test.group('Admin — relance d’un import (#1365)', (group) => {
  group.each.setup(() => truncateDb())

  test('un import en échec est joué une seule fois, notifié et journalisé', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const pending = await createImport(user)
    await settledKey(`import:${user.organizationId}:${pending.id}`)

    const response = await retry(client, admin, 'imports', pending.id)

    response.assertFlashMessage(
      'success',
      'The import is running again: the customer will be notified of the result.'
    )
    assert.lengthOf(await Client.query().where('organizationId', user.organizationId!), 2)
    assert.isNull(await PendingImport.find(pending.id))
    const notification = await Notification.findByOrFail('userId', user.id)
    assert.equal(notification.type, 'import.completed')

    const [entry] = await journal()
    assert.equal(entry.action, 'dataImportRetried')
    assert.equal(entry.target_type, 'dataImport')
    assert.equal(entry.target_id, String(pending.id))
    assert.equal(entry.admin_user_id, admin.id)
    assert.deepEqual(entry.metadata, { before: 'failed', after: 'queued' })
    assert.notInclude(JSON.stringify(entry), SECRET)

    // Second clic : l'import a abouti, rien n'est rejoué.
    const again = await retry(client, admin, 'imports', pending.id)
    again.assertFlashMessage('error', REFUSALS.notFound)
    assert.lengthOf(await Client.query().where('organizationId', user.organizationId!), 2)
    assert.lengthOf(await journal(), 1)
  })

  test('un import bloqué sans job repart', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const pending = await createStalledImport(user)
    // Un échec passé du même job ne le retient pas.
    await insertLiveJob('imports', { pendingImportId: pending.id }, 'failed')

    await retry(client, admin, 'imports', pending.id)

    assert.lengthOf(await Client.query().where('organizationId', user.organizationId!), 2)
    const [entry] = await journal()
    assert.deepEqual(entry.metadata, { before: 'stalled', after: 'queued' })
  })

  test('un nouvel échec garde l’import, avec sa raison', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    // `last_name` est `NOT NULL` : la base refuse la ligne.
    const broken = { ...clientRow('x', 'x@example.com'), lastName: null }
    const pending = await createImport(user, {
      rows: [broken as unknown as ClientImportRow],
      failureReason: 'conflict',
    })

    await retry(client, admin, 'imports', pending.id)

    await pending.refresh()
    assert.equal(pending.status, 'failed')
    assert.equal(pending.failureReason, 'unexpected')
    assert.lengthOf(await Client.query().where('organizationId', user.organizationId!), 0)
  })

  test('refuse si le plan ou le flag bloque l’import, sans notifier le client', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const limited = await createImport(await createAdminUser('starter'), {
      failureReason: 'planLimit',
    })
    const byPlan = await retry(client, admin, 'imports', limited.id)
    byPlan.assertFlashMessage('error', REFUSALS.planLimit)

    const cut = await createImport(await createAdminUser('enterprise'), {
      failureReason: 'featureDisabled',
    })
    const flags = await app.container.make(FeatureFlagService)
    await flags.setGlobal('csvImport', false, { userId: admin.id, ipAddress: null })
    const byFlag = await retry(client, admin, 'imports', cut.id)
    byFlag.assertFlashMessage('error', REFUSALS.featureDisabled)

    for (const pending of [limited, cut]) {
      await pending.refresh()
      assert.equal(pending.status, 'failed')
    }
    assert.lengthOf(await Notification.all(), 0)
    const entries = await journal()
    assert.notInclude(
      entries.map((entry) => entry.action),
      'dataImportRetried'
    )
  })

  test('refuse si le demandeur est suspendu ou n’a plus le droit d’importer', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const suspended = await createAdminUser('enterprise')
    await suspended.merge({ suspendedAt: DateTime.now() }).save()
    const demoted = await createAdminUser('enterprise')
    await OrganizationMembership.query().where('userId', demoted.id).update({ role: 'member' })

    for (const user of [suspended, demoted]) {
      const pending = await createImport(user)
      const response = await retry(client, admin, 'imports', pending.id)
      response.assertFlashMessage('error', REFUSALS.requesterNotAllowed)
      await pending.refresh()
      assert.equal(pending.status, 'failed')
    }
    assert.lengthOf(await Client.all(), 0)
    assert.lengthOf(await Notification.all(), 0)
    assert.lengthOf(await journal(), 0)
  })

  test('refuse ce qui n’est ni en échec ni bloqué, sans rien écrire', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const waitingUser = await createAdminUser('enterprise')
    const waiting = await createImport(waitingUser, {
      status: 'awaiting_confirmation',
      queuedAt: null,
      failedAt: null,
      failureReason: null,
    })
    const queued = await createImport(await createAdminUser('enterprise'), {
      status: 'queued',
      queuedAt: DateTime.now(),
      failedAt: null,
      failureReason: null,
    })
    const covered = await createStalledImport(await createAdminUser('enterprise'))
    await insertLiveJob('imports', { pendingImportId: covered.id }, 'active')

    const cases: [number, AdminDataTransferRefusal][] = [
      [waiting.id, 'stateChanged'],
      [queued.id, 'stateChanged'],
      [covered.id, 'jobInQueue'],
      [999_999, 'notFound'],
    ]
    for (const [id, refusal] of cases) {
      const response = await retry(client, admin, 'imports', id)
      response.assertFlashMessage('error', REFUSALS[refusal])
    }

    await waiting.refresh()
    assert.equal(waiting.status, 'awaiting_confirmation')
    assert.lengthOf(await Client.all(), 0)
    assert.lengthOf(await journal(), 0)
  })

  test('refuse si une ligne du fichier a été créée depuis', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const pending = await createImport(user)
    await Client.create({
      organizationId: user.organizationId!,
      firstName: 'M',
      lastName: 'Autre',
      email: 'MARTIN@example.com',
      status: 'active',
    })

    const response = await retry(client, admin, 'imports', pending.id)

    response.assertFlashMessage('error', REFUSALS.alreadyImported)
    await pending.refresh()
    assert.equal(pending.status, 'failed')
    assert.lengthOf(await Client.all(), 1)
  })

  test('refuse si le demandeur travaille ailleurs ou si le bateau est à la corbeille', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const moved = await createAdminUser('enterprise')
    const movedImport = await createImport(moved)
    const elsewhere = await OrganizationFactory.create()
    moved.organizationId = elsewhere.id
    await moved.save()

    const user = await createAdminUser('enterprise')
    const boat = await BoatFactory.merge({
      organizationId: user.organizationId!,
      deletedAt: DateTime.now(),
    }).create()
    const boatImport = await createImport(user, { type: 'expenses', boatId: boat.id, rows: [] })

    const first = await retry(client, admin, 'imports', movedImport.id)
    first.assertFlashMessage('error', REFUSALS.requesterUnavailable)
    const second = await retry(client, admin, 'imports', boatImport.id)
    second.assertFlashMessage('error', REFUSALS.boatUnavailable)
    assert.lengthOf(await journal(), 0)
  })

  test('un import verrouillé par son job n’est ni relancé ni joué deux fois', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const pending = await createStalledImport(user)
    const service = await app.container.make(CsvImportQueueService)

    const job = await db.transaction()
    try {
      await job.from('pending_imports').where('id', pending.id).forUpdate().first()
      const response = await retry(client, admin, 'imports', pending.id)
      response.assertFlashMessage('error', REFUSALS.running)
      // Seconde livraison du même job pendant que la première travaille.
      assert.isNull(await service.process(pending.id))
    } finally {
      await job.rollback()
    }
    assert.lengthOf(await Client.all(), 0)
    assert.lengthOf(await Notification.all(), 0)
  })

  test('si la file ne répond pas, l’état précédent est rétabli', async ({
    client,
    assert,
    cleanup,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const pending = await createImport(user)
    const service = await app.container.make(CsvImportQueueService)
    service.requeue = async () => {
      throw new Error('queue down')
    }
    app.container.swap(CsvImportQueueService, () => service)
    cleanup(() => app.container.restore(CsvImportQueueService))

    const response = await retry(client, admin, 'imports', pending.id)

    response.assertFlashMessage('error', REFUSALS.queueUnavailable)
    const failedAt = pending.failedAt!.toMillis()
    await pending.refresh()
    assert.equal(pending.status, 'failed')
    assert.equal(pending.failureReason, 'unexpected')
    assert.equal(pending.failedAt!.toMillis(), failedAt)
  })
})

test.group('Admin — relance d’un export (#1365)', (group) => {
  group.each.setup(() => truncateDb())

  test('un export en échec est généré à nouveau et gardé sept jours', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    await createInvoice(user.organizationId!)
    const dataExport = await createExport(user)
    await settledKey(`export:${user.organizationId}:invoices:${dataExport.id}`)

    const response = await retry(client, admin, 'exports', dataExport.id)

    response.assertFlashMessage(
      'success',
      'The export is running again: the customer will be notified of the result.'
    )
    await dataExport.refresh()
    assert.equal(dataExport.status, 'ready')
    assert.isNull(dataExport.error)
    assert.isTrue(dataExport.expiresAt > DateTime.now().plus({ days: 6 }))
    const notifications = await Notification.query().where('userId', user.id)
    assert.deepEqual(
      notifications.map((notification) => notification.type),
      ['export.ready']
    )
    assert.lengthOf(await AuditLog.query().where('action', 'export.run'), 1)

    const [entry] = await journal()
    assert.equal(entry.action, 'dataExportRetried')
    assert.equal(entry.target_type, 'dataExport')
    assert.deepEqual(entry.metadata, { before: 'failed', after: 'queued' })

    // Second clic : l'export est prêt.
    const again = await retry(client, admin, 'exports', dataExport.id)
    again.assertFlashMessage('error', REFUSALS.stateChanged)
    assert.lengthOf(await journal(), 1)
  })

  test('un export bloqué sans job repart', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const dataExport = await createStalledExport(await createAdminUser('enterprise'))

    await retry(client, admin, 'exports', dataExport.id)

    await dataExport.refresh()
    assert.equal(dataExport.status, 'ready')
  })

  test('refuse expiré, orphelin, demandeur parti, en file ou couvert par un job', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const gone = await createAdminUser('enterprise')
    const goneExport = await createExport(gone)
    await OrganizationMembership.query().where('userId', gone.id).delete()
    const covered = await createStalledExport(user)
    await insertLiveJob('exports', { exportId: covered.id })

    const cases: [DataExport | { id: number }, AdminDataTransferRefusal][] = [
      [await createExport(user, { expiresAt: DateTime.now().minus({ minutes: 1 }) }), 'expired'],
      [await createExport(user, { userId: null }), 'requesterUnavailable'],
      [goneExport, 'requesterUnavailable'],
      [await createExport(user, { status: 'pending', error: null }), 'stateChanged'],
      [covered, 'jobInQueue'],
      [{ id: 999_999 }, 'notFound'],
    ]
    for (const [dataExport, refusal] of cases) {
      const response = await retry(client, admin, 'exports', dataExport.id)
      response.assertFlashMessage('error', REFUSALS[refusal])
    }
    assert.lengthOf(await journal(), 0)
    assert.lengthOf(await DataExport.query().where('status', 'ready'), 0)
  })

  test('refuse si le demandeur a perdu ses droits, ou si le plan n’exporte plus', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const suspended = await createAdminUser('enterprise')
    await suspended.merge({ suspendedAt: DateTime.now() }).save()
    const owner = await createAdminUser('enterprise')
    await OrganizationMembership.query().where('userId', owner.id).update({ role: 'boat_owner' })
    const cases: [User, AdminDataTransferRefusal][] = [
      [suspended, 'requesterNotAllowed'],
      [owner, 'requesterNotAllowed'],
      [await createAdminUser('starter'), 'planLimit'],
    ]

    for (const [user, refusal] of cases) {
      const dataExport = await createExport(user)
      const response = await retry(client, admin, 'exports', dataExport.id)
      response.assertFlashMessage('error', REFUSALS[refusal])
      await dataExport.refresh()
      assert.equal(dataExport.status, 'failed')
    }
    assert.lengthOf(await Notification.all(), 0)
    assert.lengthOf(await journal(), 0)
  })

  test('un simple membre garde la relance de ses exports', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    await OrganizationMembership.query().where('userId', user.id).update({ role: 'member' })
    const dataExport = await createExport(user)

    await retry(client, admin, 'exports', dataExport.id)

    await dataExport.refresh()
    assert.equal(dataExport.status, 'ready')
  })

  test('un export verrouillé par son job n’est pas généré deux fois', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const dataExport = await createStalledExport(await createAdminUser('enterprise'))
    const service = await app.container.make(DataExportService)

    const job = await db.transaction()
    try {
      await job.from('data_exports').where('id', dataExport.id).forUpdate().first()
      const response = await retry(client, admin, 'exports', dataExport.id)
      response.assertFlashMessage('error', REFUSALS.running)
      assert.isNull(await service.generate(dataExport.id))
    } finally {
      await job.rollback()
    }
    await dataExport.refresh()
    assert.equal(dataExport.status, 'pending')
  })

  test('si la file ne répond pas, l’état et l’échéance sont rétablis', async ({
    client,
    assert,
    cleanup,
  }) => {
    const admin = await createPlatformAdmin()
    const dataExport = await createExport(await createAdminUser('enterprise'))
    const expiresAt = dataExport.expiresAt.toMillis()
    const service = await app.container.make(DataExportService)
    service.requeue = async () => {
      throw new Error('queue down')
    }
    app.container.swap(DataExportService, () => service)
    cleanup(() => app.container.restore(DataExportService))

    const response = await retry(client, admin, 'exports', dataExport.id)

    response.assertFlashMessage('error', REFUSALS.queueUnavailable)
    await dataExport.refresh()
    assert.equal(dataExport.status, 'failed')
    assert.include(dataExport.error!, 'boom')
    assert.equal(dataExport.expiresAt.toMillis(), expiresAt)
  })
})
