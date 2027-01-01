import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import Notification from '#models/notification'
import PendingImport from '#models/pending_import'
import FeatureFlagService from '#services/feature_flag_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import CsvImportQueueService from '#services/csv_import_queue_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { createEnterpriseAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'
import { FeatureUnavailableError } from '#exceptions/feature_flag_errors'
import type { MaintenanceImportRow } from '#shared/types/csv'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'

/**
 * Flag `csvImport` (#1104) : couper l'import le bloque sans redéploiement —
 * routes d'écriture, bouton du budget, job en file — sauf pour les
 * organisations en exception. Les exports restent disponibles.
 */

const CSV = [
  'date;title;subject;notes;engine_caption;sail_caption;cost',
  '2026-01-15;Vidange;engine;RAS;Moteur bâbord;;150',
].join('\n')

const UNAVAILABLE_FLASH = 'This feature is temporarily unavailable.'

const row: MaintenanceImportRow = {
  performedAt: '2026-01-15',
  title: 'Contrôle de coque',
  subject: 'hull',
  notes: null,
  engineCaption: null,
  sailCaption: null,
  cost: null,
}

function preview(client: ApiClient, user: User, boatId: number) {
  return client
    .post('/settings/import/preview')
    .loginAs(user)
    .fields({ type: 'maintenance', boatId: String(boatId) })
    .file('file', Buffer.from(CSV), { filename: 'import.csv', contentType: 'text/csv' })
    .redirects(0)
}

function flagService(): FeatureFlagService {
  return new FeatureFlagService(new PlatformAdminActionService())
}

async function cutGlobally(user: User) {
  await flagService().setGlobal('csvImport', false, { userId: user.id, ipAddress: null })
}

test.group('Import CSV — flag csvImport (#1104)', (group) => {
  group.each.setup(() => truncateDb())

  test('flag actif par défaut : l’aperçu fonctionne', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()

    const response = await preview(client, user, boat.id)

    response.assertStatus(302)
    assert.lengthOf(await PendingImport.all(), 1)
  })

  test('flag coupé : preview et confirm sont refusés, sans upsell', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    await cutGlobally(user)

    const previewResponse = await preview(client, user, boat.id)
    previewResponse.assertStatus(302)
    previewResponse.assertFlashMessage('error', UNAVAILABLE_FLASH)
    assert.lengthOf(await PendingImport.all(), 0)

    const pending = await PendingImport.create({
      userId: user.id,
      boatId: boat.id,
      type: 'maintenance',
      rows: [row],
      status: 'awaiting_confirmation',
    })
    const confirm = await client
      .post('/settings/import/confirm')
      .loginAs(user)
      .withSession({ pendingImportId: pending.id })
      .fields({ type: 'maintenance', boatId: String(boat.id) })
      .redirects(0)
    confirm.assertFlashMessage('error', UNAVAILABLE_FLASH)
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)
  })

  test('flag coupé : une exception forcée active laisse l’organisation importer', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    await cutGlobally(user)
    await flagService().setOverride('csvImport', user.organizationId!, true, {
      userId: user.id,
      ipAddress: null,
    })

    const response = await preview(client, user, boat.id)

    response.assertStatus(302)
    assert.lengthOf(await PendingImport.all(), 1)
  })

  test('flag coupé : l’écran reste ouvert, signale l’indisponibilité et ne propose aucun type', async ({
    client,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await cutGlobally(user)

    const response = await client.get('/settings/import').loginAs(user).withInertia()

    response.assertStatus(200)
    assert.isTrue(response.inertiaProps.importUnavailable as boolean)
    assert.isFalse(response.inertiaProps.canImport as boolean)
    assert.deepEqual(response.inertiaProps.importTypes, [])
  })

  test('flag coupé : les exports restent disponibles', async ({ client }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    await cutGlobally(user)

    const response = await client.get(`/boats/${boat.id}/export/budget.csv`).loginAs(user)

    response.assertStatus(200)
  })

  test('la prop partagée ne contient que les clés actives', async ({ client, assert }) => {
    const user = await createEnterpriseAdminUser()
    // Les autres flags actifs par défaut (`tags`, #1163) sont coupés : la
    // liste ne parle que de `csvImport`.
    await flagService().setGlobal('tags', false, { userId: user.id, ipAddress: null })

    const before = await client.get('/settings/import').loginAs(user).withInertia()
    assert.deepEqual(before.inertiaProps.featureFlags, ['csvImport'])

    await cutGlobally(user)
    const after = await client.get('/settings/import').loginAs(user).withInertia()
    assert.deepEqual(after.inertiaProps.featureFlags, [])
  })

  test('un import déjà en file échoue proprement si le flag est coupé avant le job', async ({
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    const queued = await PendingImport.create({
      userId: user.id,
      boatId: boat.id,
      type: 'maintenance',
      rows: [row],
      status: 'queued',
    })
    await cutGlobally(user)

    const service = await app.container.make(CsvImportQueueService)
    const error = await service.process(queued.id)

    assert.instanceOf(error, FeatureUnavailableError)
    assert.lengthOf(await BoatMaintenanceEvent.query().where('boatId', boat.id), 0)
    // Gardé en échec pour le support (#1365), sans rien écrire.
    await queued.refresh()
    assert.equal(queued.status, 'failed')
    assert.equal(queued.failureReason, 'featureDisabled')
    const notifications = await Notification.query().where('userId', user.id)
    assert.lengthOf(notifications, 1)
    assert.equal(notifications[0].type, 'import.failed')
  })
})
