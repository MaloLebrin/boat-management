import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import AdminDashboardService from '#services/admin_dashboard_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import {
  ADMIN_DATA_TRANSFERS_PATH as PATH,
  ADMIN_DATA_TRANSFERS_PER_PAGE,
  ADMIN_DATA_TRANSFERS_STALLED_MINUTES,
} from '#shared/constants/admin'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import type { AdminDataTransferRow, AdminDataTransfersIndexProps } from '#shared/types/admin'
import {
  createExport,
  createImport,
  createStalledExport,
  createStalledImport,
  insertLiveJob,
  SECRET,
} from '#tests/functional/admin/data_transfers_helpers'
import { createPlatformAdmin } from '#tests/functional/admin/impersonation_helpers'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Écran Imports et exports du back-office plateforme (#1365) : métadonnées des
 * `pending_imports` et `data_exports`, jamais leur contenu.
 */

test.group('Admin — imports et exports : accès (#1365)', (group) => {
  group.each.setup(() => truncateDb())

  test('404 sur les trois routes pour un anonyme et un admin d’organisation', async ({
    client,
    assert,
  }) => {
    const orgAdmin = await createAdminUser('enterprise')
    const pending = await createImport(orgAdmin)
    const dataExport = await createExport(orgAdmin)
    const retries = [
      `${PATH}/imports/${pending.id}/retry`,
      `${PATH}/exports/${dataExport.id}/retry`,
    ]

    const anonymousIndex = await client.get(PATH).redirects(0)
    anonymousIndex.assertStatus(404)
    const memberIndex = await client.get(PATH).loginAs(orgAdmin).redirects(0)
    memberIndex.assertStatus(404)
    for (const url of retries) {
      const anonymous = await client.post(url).redirects(0)
      anonymous.assertStatus(404)
      const member = await client.post(url).loginAs(orgAdmin).redirects(0)
      member.assertStatus(404)
    }

    await pending.refresh()
    await dataExport.refresh()
    assert.equal(pending.status, 'failed')
    assert.equal(dataExport.status, 'failed')
  })
})

test.group('Admin — imports et exports : liste (#1365)', (group) => {
  group.each.setup(() => truncateDb())

  test('écran vide, filtres par défaut', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get(PATH).loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/data_transfers/index')
    const props = response.inertiaProps as unknown as AdminDataTransfersIndexProps
    assert.deepEqual(props.filters, { kind: 'import', state: '', q: '', page: 1 })
    assert.deepEqual(props.transfers.data, [])
    assert.deepEqual(props.summary, {
      import: { failed: 0, stalled: 0 },
      export: { failed: 0, stalled: 0 },
    })
    assert.equal(props.stalledMinutes, ADMIN_DATA_TRANSFERS_STALLED_MINUTES)
  })

  test('chaque état d’import, avec sa relance possible ou non', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    // Une attente par demandeur : contrainte d'unicité de `pending_imports`.
    const requester = async () =>
      UserFactory.merge({ organizationId: user.organizationId }).create()
    const failed = await createImport(user)
    const waiting = await createImport(await requester(), {
      status: 'awaiting_confirmation',
      queuedAt: null,
      failedAt: null,
      failureReason: null,
    })
    const queued = await createImport(await requester(), {
      status: 'queued',
      queuedAt: DateTime.now(),
      failedAt: null,
      failureReason: null,
    })
    const stalled = await createStalledImport(await requester())
    const covered = await createStalledImport(await requester())
    await insertLiveJob('imports', { pendingImportId: covered.id })
    // Un job d'une autre file avec le même numéro ne couvre rien.
    await insertLiveJob('exports', { exportId: stalled.id })

    const response = await client.get(PATH).loginAs(admin).withInertia()
    const props = response.inertiaProps as unknown as AdminDataTransfersIndexProps
    const byId = new Map(props.transfers.data.map((row) => [row.id, row]))

    const view = (id: number) => [byId.get(id)?.state, byId.get(id)?.retry]
    assert.deepEqual(view(failed.id), ['failed', 'available'])
    assert.deepEqual(view(waiting.id), ['awaitingConfirmation', null])
    assert.deepEqual(view(queued.id), ['queued', null])
    assert.deepEqual(view(stalled.id), ['stalled', 'available'])
    assert.deepEqual(view(covered.id), ['stalled', 'jobInQueue'])
    assert.deepEqual(props.summary.import, { failed: 1, stalled: 2 })

    const row = byId.get(failed.id)!
    assert.equal(row.rowCount, 2)
    assert.equal(row.failureReason, 'unexpected')
    assert.equal(row.requester?.email, user.email)
    assert.equal(row.organization?.id, user.organizationId)
    assert.equal(
      DateTime.fromISO(row.keptUntil!).toISODate(),
      failed.failedAt!.plus({ days: 7 }).toISODate()
    )
  })

  test('l’organisation d’un import de bateau vient du bateau', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
    await createImport(user, { organizationId: null, boatId: boat.id, type: 'expenses', rows: [] })

    const response = await client.get(PATH).loginAs(admin).withInertia()
    const { transfers } = response.inertiaProps as unknown as AdminDataTransfersIndexProps
    assert.equal(transfers.data[0].organization?.id, user.organizationId)
  })

  test('chaque état d’export ; un demandeur supprimé empêche la relance', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const failed = await createExport(user)
    const orphan = await createExport(user, { userId: null })
    const ready = await createExport(user, { status: 'ready', error: null, rowCount: 9 })
    const queued = await createExport(user, { status: 'pending', error: null })
    const stalled = await createStalledExport(user)
    const expired = await createExport(user, { expiresAt: DateTime.now().minus({ hours: 1 }) })

    const response = await client.get(PATH).qs({ kind: 'export' }).loginAs(admin).withInertia()
    const props = response.inertiaProps as unknown as AdminDataTransfersIndexProps
    const byId = new Map(props.transfers.data.map((row) => [row.id, row]))
    const view = (id: number) => [byId.get(id)?.state, byId.get(id)?.retry]

    assert.deepEqual(view(failed.id), ['failed', 'available'])
    assert.deepEqual(view(orphan.id), ['failed', 'requesterUnavailable'])
    assert.isNull(byId.get(orphan.id)?.requester)
    assert.deepEqual(view(ready.id), ['ready', null])
    assert.equal(byId.get(ready.id)?.rowCount, 9)
    assert.deepEqual(view(queued.id), ['queued', null])
    assert.deepEqual(view(stalled.id), ['stalled', 'available'])
    assert.deepEqual(view(expired.id), ['expired', null])
    assert.deepEqual(props.summary.export, { failed: 2, stalled: 1 })

    // La tuile du tableau de bord lit les mêmes compteurs.
    const dashboardService = await app.container.make(AdminDashboardService)
    const overview = await dashboardService.overview()
    assert.deepEqual(overview.dataTransfers, props.summary)
  })

  test('ni contenu, ni paramètres, ni message d’erreur, ni lien de téléchargement', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    await createImport(user)
    await createExport(user)
    await createExport(user, { status: 'ready', content: Buffer.from(SECRET), filename: SECRET })

    const expected: (keyof AdminDataTransferRow)[] = [
      'createdAt',
      'failedAt',
      'failureReason',
      'id',
      'keptUntil',
      'organization',
      'queuedAt',
      'requester',
      'retry',
      'rowCount',
      'state',
      'type',
    ]
    for (const kind of ['import', 'export']) {
      const response = await client.get(PATH).qs({ kind }).loginAs(admin).withInertia()
      const props = response.inertiaProps as unknown as AdminDataTransfersIndexProps
      assert.isNotEmpty(props.transfers.data)
      for (const row of props.transfers.data) assert.sameMembers(Object.keys(row), expected)
      const body = JSON.stringify(props)
      assert.notInclude(body, SECRET)
      assert.notInclude(body, 'martin@example.com')
      assert.notInclude(body, 'signature=')
    }
  })

  test('filtre par état et recherche ; une valeur inconnue est ignorée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    const other = await createAdminUser('enterprise')
    const failed = await createImport(user)
    const stalled = await createStalledImport(other)
    const ids = async (qs: Record<string, string>) => {
      const response = await client.get(PATH).qs(qs).loginAs(admin).withInertia()
      const props = response.inertiaProps as unknown as AdminDataTransfersIndexProps
      return props.transfers.data.map((row) => row.id)
    }

    assert.deepEqual(await ids({ state: 'failed' }), [failed.id])
    assert.deepEqual(await ids({ state: 'stalled' }), [stalled.id])
    assert.deepEqual(await ids({ q: other.email.toUpperCase() }), [stalled.id])
    assert.deepEqual(await ids({ q: '%' }), [])
    // `ready` n'existe que pour les exports.
    assert.sameMembers(await ids({ state: 'ready' }), [failed.id, stalled.id])
  })

  test('pagine, et ramène une page trop haute à la dernière', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const user = await createAdminUser('enterprise')
    for (let i = 0; i < ADMIN_DATA_TRANSFERS_PER_PAGE + 1; i += 1) await createExport(user)

    const response = await client
      .get(PATH)
      .qs({ kind: 'export', page: 99 })
      .loginAs(admin)
      .withInertia()
    const { transfers } = response.inertiaProps as unknown as AdminDataTransfersIndexProps
    assert.lengthOf(transfers.data, 1)
    assert.equal(transfers.meta.currentPage, 2)
    assert.equal(transfers.meta.total, ADMIN_DATA_TRANSFERS_PER_PAGE + 1)
  })

  test('la démo publique n’est ni listée ni comptée', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const demo = await OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()
    const user = await UserFactory.merge({ organizationId: demo.id }).create()
    await createImport(user)
    await createExport(user)

    for (const kind of ['import', 'export']) {
      const response = await client.get(PATH).qs({ kind }).loginAs(admin).withInertia()
      const props = response.inertiaProps as unknown as AdminDataTransfersIndexProps
      assert.deepEqual(props.transfers.data, [])
      assert.deepEqual(props.summary[kind as 'import'], { failed: 0, stalled: 0 })
    }
  })
})
