import { test } from '@japa/runner'
import type { Assert } from '@japa/assert'
import app from '@adonisjs/core/services/app'
import type { ApiClient } from '@japa/api-client'
import { DateTime } from 'luxon'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import Client from '#models/client'
import Notification from '#models/notification'
import OrganizationMembership from '#models/organization_membership'
import PendingImport from '#models/pending_import'
import type User from '#models/user'
import { BoatFactory } from '#database/factories/boat_factory'
import AuditLogService from '#services/audit_log_service'
import CsvImportQueueService from '#services/csv_import_queue_service'
import {
  CSV_IMPORT_ASYNC_THRESHOLD,
  CSV_IMPORT_QUEUED_STALE_HOURS,
} from '#shared/constants/csv_import'
import type { ClientImportRow, MaintenanceImportRow } from '#shared/types/csv'
import { truncateDb } from '#tests/utils/db'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'

/**
 * Import CSV en arrière-plan (#934) : au-delà de `CSV_IMPORT_ASYNC_THRESHOLD`
 * lignes, le `confirm` passe l'attente à `queued` et le job
 * `ProcessCsvImport` joue l'import (queue `sync` en test : il tourne pendant
 * la requête), puis notifie le demandeur. Tant qu'une attente est `queued`,
 * ni `preview`, ni `confirm`, ni `cancel` (avant le délai de secours) ne la
 * touchent.
 */

const HEADERS = 'date;title;subject;notes;engine_caption;sail_caption;cost'

function buildValidCsv(count: number): string {
  const rows = Array.from(
    { length: count },
    (_, i) => `2026-01-15;Vidange ${i};engine;RAS;Moteur bâbord;;150`
  )
  return `${HEADERS}\n${rows.join('\n')}\n`
}

function maintenanceRow(title: string): MaintenanceImportRow {
  return {
    performedAt: '2026-01-15',
    title,
    subject: 'hull',
    notes: null,
    engineCaption: null,
    sailCaption: null,
    cost: null,
  }
}

async function previewAndConfirm(client: ApiClient, user: User, boatId: number, rows: number) {
  await client
    .post('/settings/import/preview')
    .loginAs(user)
    .fields({ type: 'maintenance', boatId: String(boatId) })
    .file('file', Buffer.from(buildValidCsv(rows)), {
      filename: 'import.csv',
      contentType: 'text/csv',
    })
    .redirects(0)

  const pending = await PendingImport.findByOrFail('userId', user.id)

  return client
    .post('/settings/import/confirm')
    .loginAs(user)
    .withSession({ pendingImportId: pending.id })
    .fields({ type: 'maintenance', boatId: String(boatId) })
    .redirects(0)
}

async function queuedImport(user: User, boatId: number, queuedAt: DateTime = DateTime.now()) {
  return PendingImport.create({
    userId: user.id,
    boatId,
    type: 'maintenance',
    rows: [maintenanceRow('Contrôle de coque')],
    status: 'queued',
    queuedAt,
  })
}

async function importNotifications(user: User) {
  return Notification.query().where('userId', user.id).whereLike('type', 'import.%')
}

/** Un échec n'efface plus l'attente : le support la voit et peut la relancer (#1365). */
async function assertKeptAsFailed(
  assert: Assert,
  pending: PendingImport,
  reason: PendingImport['failureReason']
) {
  await pending.refresh()
  assert.equal(pending.status, 'failed')
  assert.equal(pending.failureReason, reason)
  assert.isNotNull(pending.failedAt)
}

test.group('Import CSV en arrière-plan — au-delà du seuil', (group) => {
  group.each.setup(() => truncateDb())

  test('au-delà du seuil, le job importe tout et notifie le demandeur', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const rowCount = CSV_IMPORT_ASYNC_THRESHOLD + 1

    const confirm = await previewAndConfirm(client, user, boat.id, rowCount)

    confirm.assertStatus(302)
    confirm.assertFlashMessage(
      'success',
      `${rowCount} rows are being imported in the background. You will be notified when it is done.`
    )
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), rowCount)
    assert.lengthOf(await PendingImport.all(), 0)

    const notifications = await importNotifications(user)
    assert.lengthOf(notifications, 1)
    assert.equal(notifications[0].type, 'import.completed')
    assert.equal(notifications[0].actionUrl, '/settings/import')
  })

  test('au seuil, l’import reste synchrone et ne notifie rien', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const confirm = await previewAndConfirm(client, user, boat.id, CSV_IMPORT_ASYNC_THRESHOLD)

    confirm.assertFlashMessage(
      'success',
      `${CSV_IMPORT_ASYNC_THRESHOLD} rows imported successfully.`
    )
    assert.lengthOf(
      await BoatMaintenanceEvent.query().where('boatId', boat.id),
      CSV_IMPORT_ASYNC_THRESHOLD
    )
    assert.lengthOf(await importNotifications(user), 0)
  })
})

test.group('Import CSV en arrière-plan — attente en file', (group) => {
  group.each.setup(() => truncateDb())

  test('l’écran signale l’import en cours au lieu d’une attente à confirmer', async ({
    client,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    await queuedImport(user, boat.id)

    const response = await client.get('/settings/import').loginAs(user).withInertia()

    response.assertInertiaPropsContains({ importInProgress: true, hasPendingImport: false })
  })

  test('un nouveau preview ne remplace pas une attente en file', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedImport(user, boat.id)

    const response = await client
      .post('/settings/import/preview')
      .loginAs(user)
      .fields({ type: 'maintenance', boatId: String(boat.id) })
      .file('file', Buffer.from(buildValidCsv(2)), {
        filename: 'import.csv',
        contentType: 'text/csv',
      })
      .redirects(0)

    response.assertFlashMessage(
      'error',
      'An import is already running for your account. Wait for its completion notification before starting another one.'
    )
    const stillThere = await PendingImport.findOrFail(pending.id)
    assert.lengthOf(stillThere.rows, 1)
  })

  test('une attente en file ne se confirme pas une seconde fois', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedImport(user, boat.id)

    const response = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'maintenance', boatId: String(boat.id) })
      .redirects(0)

    response.assertFlashMessage(
      'error',
      'An import is already running for your account. Wait for its completion notification before starting another one.'
    )
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)
    assert.isNotNull(await PendingImport.find(pending.id))
  })

  test('une attente en file récente ne s’annule pas', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedImport(user, boat.id)

    const response = await client.post('/settings/import/cancel').loginAs(user).redirects(0)

    response.assertStatus(302)
    assert.isNotNull(await PendingImport.find(pending.id))
  })

  test('une attente en file trop ancienne (worker arrêté) s’annule', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedImport(
      user,
      boat.id,
      DateTime.now().minus({ hours: CSV_IMPORT_QUEUED_STALE_HOURS, minutes: 1 })
    )

    await client.post('/settings/import/cancel').loginAs(user).redirects(0)

    assert.isNull(await PendingImport.find(pending.id))
  })
})

test.group('Import CSV en arrière-plan — échecs du job', (group) => {
  group.each.setup(() => truncateDb())

  test('un plan qui baisse pendant l’attente fait échouer l’import, notifié', async ({
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedImport(user, boat.id)

    await user.load('organization')
    user.organization.plan = 'pro'
    await user.organization.save()

    const service = await app.container.make(CsvImportQueueService)
    const error = await service.process(pending.id)

    assert.instanceOf(error, Error)
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)
    await assertKeptAsFailed(assert, pending, 'planLimit')
    const notifications = await importNotifications(user)
    assert.lengthOf(notifications, 1)
    assert.equal(notifications[0].type, 'import.failed')
  })

  test('un demandeur qui perd le droit d’importer pendant l’attente n’importe rien', async ({
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedImport(user, boat.id)
    await OrganizationMembership.query().where('userId', user.id).update({ role: 'member' })

    const service = await app.container.make(CsvImportQueueService)
    assert.instanceOf(await service.process(pending.id), Error)

    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)
    await assertKeptAsFailed(assert, pending, 'requesterNotAllowed')
  })

  test('une ligne qui échoue en base annule tout l’import, notifié', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    // La seconde ligne viole `NOT NULL` sur le titre : la transaction de
    // `importMaintenanceRows` doit emporter la première avec elle.
    const broken = { ...maintenanceRow('x'), title: null } as unknown as MaintenanceImportRow
    const pending = await PendingImport.create({
      userId: user.id,
      boatId: boat.id,
      type: 'maintenance',
      rows: [maintenanceRow('Contrôle de coque'), broken],
      status: 'queued',
      queuedAt: DateTime.now(),
    })

    const service = await app.container.make(CsvImportQueueService)
    const error = await service.process(pending.id)

    assert.instanceOf(error, Error)
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)
    await assertKeptAsFailed(assert, pending, 'unexpected')
    const notifications = await importNotifications(user)
    assert.equal(notifications[0]?.type, 'import.failed')
  })

  test('un audit refusé par la base annule tout l’import, gardé en échec', async ({
    assert,
    cleanup,
  }) => {
    class RefusedAuditLogService extends AuditLogService {
      override async log(params: Parameters<AuditLogService['log']>[0]) {
        await params.client?.rawQuery('select 1 / 0')
      }
    }
    app.container.swap(AuditLogService, () => new RefusedAuditLogService())
    cleanup(() => app.container.restore(AuditLogService))
    const user = await createEnterpriseAdminUser()
    const row = { firstName: 'Anne', lastName: 'Martin', email: null, phone: null }
    const pending = await PendingImport.create({
      userId: user.id,
      organizationId: user.organizationId,
      boatId: null,
      type: 'clients',
      rows: [row as ClientImportRow],
      status: 'queued',
      queuedAt: DateTime.now(),
    })

    const service = await app.container.make(CsvImportQueueService)
    assert.instanceOf(await service.process(pending.id), Error)

    assert.lengthOf(await Client.query().where('organizationId', user.organizationId!), 0)
    await assertKeptAsFailed(assert, pending, 'unexpected')
    const notifications = await importNotifications(user)
    assert.equal(notifications[0]?.type, 'import.failed')
  })

  test('un bateau à la corbeille laisse un échec au support, sans notifier', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({
      organizationId: user.organizationId!,
      deletedAt: DateTime.now(),
    }).create()
    const pending = await queuedImport(user, boat.id)
    const service = await app.container.make(CsvImportQueueService)

    assert.isNull(await service.process(pending.id))
    await assertKeptAsFailed(assert, pending, 'boatUnavailable')
    assert.lengthOf(await importNotifications(user), 0)
  })

  test('un import en échec ne se confirme plus, et un nouvel aperçu le remplace', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const pending = await queuedImport(user, boat.id)
    await pending
      .merge({ status: 'failed', failedAt: DateTime.now(), failureReason: 'unexpected' })
      .save()

    const screen = await client.get('/settings/import').loginAs(user).withInertia()
    screen.assertInertiaPropsContains({ importInProgress: false, hasPendingImport: false })

    const confirm = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'maintenance', boatId: String(boat.id) })
      .redirects(0)
    confirm.assertStatus(302)
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)

    await client
      .post('/settings/import/preview')
      .loginAs(user)
      .fields({ type: 'maintenance', boatId: String(boat.id) })
      .file('file', Buffer.from(buildValidCsv(2)), {
        filename: 'import.csv',
        contentType: 'text/csv',
      })
      .redirects(0)
    const waiting = await PendingImport.findByOrFail('userId', user.id)
    assert.equal(waiting.status, 'awaiting_confirmation')
    assert.isNull(waiting.failedAt)
    assert.isNull(waiting.failureReason)
    assert.lengthOf(await PendingImport.all(), 1)
  })

  test('une attente annulée entre-temps est ignorée par le job', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    const service = await app.container.make(CsvImportQueueService)

    assert.isNull(await service.process(999_999))
    assert.lengthOf(await importNotifications(user), 0)
  })
})

test.group('Import de flotte en arrière-plan (#872)', (group) => {
  group.each.setup(() => truncateDb())

  test('un import de clients au-delà du seuil passe par le job, sans bateau', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const count = CSV_IMPORT_ASYNC_THRESHOLD + 1
    const rows = Array.from({ length: count }, (_, i) => `Client;N${i};c${i}@example.com`)
    await client
      .post('/settings/import/preview')
      .loginAs(user)
      .fields({ type: 'clients' })
      .file('file', Buffer.from(`first_name;last_name;email\n${rows.join('\n')}\n`), {
        filename: 'clients.csv',
        contentType: 'text/csv',
      })
      .redirects(0)
    const pending = await PendingImport.findByOrFail('userId', user.id)
    assert.isNull(pending.boatId)

    await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'clients' })
      .redirects(0)

    assert.lengthOf(await Client.query().where('organizationId', user.organizationId!), count)
    assert.isNull(await PendingImport.find(pending.id))
    const notification = await Notification.query().where('userId', user.id).firstOrFail()
    assert.equal(notification.type, 'import.completed')
  })

  test('le job revérifie le plafond de bateaux et échoue proprement', async ({ assert }) => {
    const user = await createEnterpriseAdminUser()
    await user.load('organization')
    user.organization.plan = 'starter'
    await user.organization.save()
    const pending = await PendingImport.create({
      userId: user.id,
      boatId: null,
      type: 'boats',
      rows: ['A1', 'B2', 'C3'].map((name) => ({
        name,
        manufacturer: null,
        model: null,
        yearBuilt: null,
        lengthM: null,
        registrationNumber: null,
        hullIdentificationNumber: null,
        homePort: null,
      })),
      status: 'queued',
      queuedAt: DateTime.now(),
    })

    const service = await app.container.make(CsvImportQueueService)
    const error = await service.process(pending.id)

    assert.isNotNull(error)
    await assertKeptAsFailed(assert, pending, 'planLimit')
    const notification = await Notification.query().where('userId', user.id).firstOrFail()
    assert.equal(notification.type, 'import.failed')
  })
})
