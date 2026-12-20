import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import AdminDashboardService from '#services/admin_dashboard_service'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import {
  ADMIN_JOBS_ERROR_EXCERPT_LENGTH,
  ADMIN_JOBS_FAILED_PER_PAGE,
} from '#shared/constants/admin'
import { QUEUE_PRIORITY_SCORE_MULTIPLIER } from '#shared/helpers/queue_health'
import type {
  AdminFailedJobFacets,
  AdminFailedJobFilters,
  AdminFailedJobsPaginated,
  AdminJobQueue,
  AdminJobSchedule,
  AdminStalledJob,
} from '#shared/types/admin'
import { createAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Écran Santé des jobs du back-office plateforme (#1159) : lecture seule des
 * tables de `@boringnode/queue`, réservée aux comptes `is_platform_admin`
 * (404 pour tout autre). Le payload d'un job ne sort jamais dans les props.
 */

const PATH = '/admin/jobs'
const MINUTE = 60_000
const SECRET = 'destinataire-secret@example.com'

async function createPlatformAdmin(): Promise<User> {
  const user = await UserFactory.create()
  user.isPlatformAdmin = true
  await user.save()
  return user
}

let sequence = 0

interface JobSeed {
  queue?: string
  status: 'pending' | 'active' | 'delayed' | 'completed' | 'failed'
  name?: string
  attempts?: number
  enqueuedAt?: number
  acquiredAt?: number | null
  finishedAt?: number | null
  error?: string | null
}

async function insertJob(seed: JobSeed): Promise<string> {
  sequence += 1
  const id = `job-${sequence}`
  const enqueuedAt = seed.enqueuedAt ?? Date.now()
  await db.table('queue_jobs').insert({
    id,
    queue: seed.queue ?? 'default',
    status: seed.status,
    data: JSON.stringify({
      id,
      name: seed.name ?? 'SendEmail',
      payload: { to: SECRET, text: 'corps du message' },
      attempts: seed.attempts ?? 0,
    }),
    score: 5 * QUEUE_PRIORITY_SCORE_MULTIPLIER + enqueuedAt,
    acquired_at: seed.acquiredAt ?? null,
    finished_at: seed.finishedAt ?? null,
    error: seed.error ?? null,
  })
  return id
}

async function insertSchedule(
  id: string,
  over: { name?: string; status?: string; nextRunAt?: Date | null; lastRunAt?: Date | null } = {}
): Promise<void> {
  await db.table('queue_schedules').insert({
    id,
    name: over.name ?? 'PurgeAuditLogs',
    status: over.status ?? 'active',
    payload: '{}',
    cron_expression: '0 3 * * *',
    timezone: 'Europe/Paris',
    run_count: 4,
    // Dates en epoch ms depuis `@boringnode/queue` 0.8 (#1165).
    next_run_at:
      over.nextRunAt === undefined ? Date.now() + 3600_000 : (over.nextRunAt?.getTime() ?? null),
    last_run_at: over.lastRunAt?.getTime() ?? null,
    created_at: Date.now(),
  })
}

test.group('Admin — jobs : accès (#1159)', (group) => {
  group.each.setup(() => truncateDb())

  test('404 pour un anonyme, sans redirection vers /login', async ({ client }) => {
    const response = await client.get(PATH).redirects(0)
    response.assertStatus(404)
  })

  test('404 pour un admin d’organisation', async ({ client }) => {
    const orgAdmin = await createAdminUser('enterprise')
    const response = await client.get(PATH).loginAs(orgAdmin).redirects(0)
    response.assertStatus(404)
  })

  test('un admin plateforme voit l’écran vide, filtres par défaut', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    const response = await client.get(PATH).loginAs(admin).withInertia()

    response.assertStatus(200)
    response.assertInertiaComponent('admin/jobs/index')
    const props = response.inertiaProps
    assert.deepEqual(props.filters as AdminFailedJobFilters, { queue: '', job: '', page: 1 })
    assert.deepEqual(props.schedules, [])
    assert.deepEqual(props.queues, [])
    assert.deepEqual(props.stalled, [])
    assert.equal((props.failed as AdminFailedJobsPaginated).meta.total, 0)
    assert.equal(props.failedRetentionDays, 14)
  })
})

test.group('Admin — jobs : tâches planifiées (#1159)', (group) => {
  group.each.setup(() => truncateDb())

  test('en retard, à l’heure, en pause ; les annulées disparaissent', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await insertSchedule('daily-a-late', {
      nextRunAt: new Date(Date.now() - 30 * MINUTE),
      lastRunAt: new Date(Date.now() - 1440 * MINUTE),
    })
    await insertSchedule('daily-b-ok', { name: 'SendReminderEmails' })
    await insertSchedule('daily-c-paused', {
      status: 'paused',
      nextRunAt: new Date(Date.now() - 600 * MINUTE),
    })
    await insertSchedule('daily-d-cancelled', { status: 'cancelled' })
    // Échecs récents du job de la tâche en retard ; un ancien ne compte pas.
    await insertJob({ status: 'failed', name: 'PurgeAuditLogs', finishedAt: Date.now() - MINUTE })
    await insertJob({
      status: 'failed',
      name: 'PurgeAuditLogs',
      finishedAt: Date.now() - 3 * 1440 * MINUTE,
    })

    const response = await client.get(PATH).loginAs(admin).withInertia()
    const schedules = response.inertiaProps.schedules as AdminJobSchedule[]

    assert.deepEqual(
      schedules.map((s) => [s.id, s.late, s.paused]),
      [
        ['daily-a-late', true, false],
        ['daily-b-ok', false, false],
        ['daily-c-paused', false, true],
      ]
    )
    const late = schedules[0]
    assert.equal(late.jobName, 'PurgeAuditLogs')
    assert.equal(late.cronExpression, '0 3 * * *')
    assert.equal(late.timezone, 'Europe/Paris')
    assert.equal(late.runCount, 4)
    assert.isString(late.lastRunAt)
    assert.equal(late.recentFailures, 1)
    assert.equal(schedules[1].recentFailures, 0)
  })
})

test.group('Admin — jobs : files et jobs bloqués (#1159)', (group) => {
  group.each.setup(() => truncateDb())

  test('compte les jobs par file et statut, repère la file engorgée', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    const oldest = Date.now() - 40 * MINUTE
    await insertJob({ queue: 'emails', status: 'pending', enqueuedAt: oldest })
    await insertJob({ queue: 'emails', status: 'pending', enqueuedAt: Date.now() - MINUTE })
    await insertJob({ queue: 'emails', status: 'failed', finishedAt: Date.now() })
    await insertJob({ queue: 'default', status: 'pending', enqueuedAt: Date.now() - MINUTE })
    await insertJob({ queue: 'default', status: 'delayed' })
    await insertJob({ queue: 'default', status: 'active', acquiredAt: Date.now() })
    // Un job abouti gardé ne compte dans aucune colonne.
    await insertJob({ queue: 'ai', status: 'completed', finishedAt: Date.now() })

    const response = await client.get(PATH).loginAs(admin).withInertia()
    const queues = response.inertiaProps.queues as AdminJobQueue[]

    assert.deepEqual(
      queues.map((q) => [q.name, q.pending, q.delayed, q.active, q.failed, q.backlogged]),
      [
        ['default', 1, 1, 1, 0, false],
        ['emails', 2, 0, 0, 1, true],
      ]
    )
    assert.equal(
      DateTime.fromISO(queues[1].oldestPendingAt ?? '').toMillis(),
      oldest,
      'le plus ancien job en attente, d’après son score'
    )
  })

  test('jobs actifs depuis plus de 15 min, les plus anciens d’abord', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await insertJob({ status: 'active', name: 'Recent', acquiredAt: Date.now() - 2 * MINUTE })
    await insertJob({
      status: 'active',
      name: 'Stuck',
      queue: 'ai',
      attempts: 2,
      acquiredAt: Date.now() - 20 * MINUTE,
    })
    await insertJob({ status: 'active', name: 'Older', acquiredAt: Date.now() - 90 * MINUTE })

    const response = await client.get(PATH).loginAs(admin).withInertia()
    const stalled = response.inertiaProps.stalled as AdminStalledJob[]

    assert.deepEqual(
      stalled.map((job) => [job.jobName, job.queue]),
      [
        ['Older', 'default'],
        ['Stuck', 'ai'],
      ]
    )
    assert.equal(stalled[1].attempts, 2)
  })
})

test.group('Admin — jobs : échecs (#1159)', (group) => {
  group.each.setup(() => truncateDb())

  test('les plus récents d’abord, erreur tronquée, payload jamais exposé', async ({
    client,
    assert,
  }) => {
    const admin = await createPlatformAdmin()
    await insertJob({
      status: 'failed',
      name: 'SendEmail',
      queue: 'emails',
      attempts: 5,
      finishedAt: Date.now() - 2 * MINUTE,
      error: 'x'.repeat(ADMIN_JOBS_ERROR_EXCERPT_LENGTH + 50),
    })
    await insertJob({
      status: 'failed',
      name: 'GenerateExport',
      finishedAt: Date.now() - MINUTE,
      error: 'Timeout\n  at foo',
    })

    const response = await client.get(PATH).loginAs(admin).withInertia()
    const failed = response.inertiaProps.failed as AdminFailedJobsPaginated

    assert.deepEqual(
      failed.data.map((job) => [job.jobName, job.queue, job.attempts, job.error?.length]),
      [
        ['GenerateExport', 'default', 0, 'Timeout at foo'.length],
        ['SendEmail', 'emails', 5, ADMIN_JOBS_ERROR_EXCERPT_LENGTH],
      ]
    )
    assert.notInclude(JSON.stringify(response.inertiaProps), SECRET)
    assert.notInclude(JSON.stringify(response.inertiaProps), 'corps du message')
    assert.deepEqual(response.inertiaProps.facets as AdminFailedJobFacets, {
      queues: ['default', 'emails'],
      jobNames: ['GenerateExport', 'SendEmail'],
    })
  })

  test('filtres par file et par nom de job, pagination', async ({ client, assert }) => {
    const admin = await createPlatformAdmin()
    for (let i = 0; i < ADMIN_JOBS_FAILED_PER_PAGE + 2; i++) {
      await insertJob({ status: 'failed', name: 'SendEmail', queue: 'emails', finishedAt: i })
    }
    await insertJob({ status: 'failed', name: 'GenerateExport', finishedAt: Date.now() })

    const byQueue = await client.get(`${PATH}?queue=emails&page=2`).loginAs(admin).withInertia()
    const queuePage = byQueue.inertiaProps.failed as AdminFailedJobsPaginated
    assert.equal(queuePage.meta.total, ADMIN_JOBS_FAILED_PER_PAGE + 2)
    assert.equal(queuePage.meta.currentPage, 2)
    assert.lengthOf(queuePage.data, 2)

    const byJob = await client.get(`${PATH}?job=GenerateExport`).loginAs(admin).withInertia()
    const jobPage = byJob.inertiaProps.failed as AdminFailedJobsPaginated
    assert.deepEqual(
      jobPage.data.map((job) => job.jobName),
      ['GenerateExport']
    )
    assert.deepEqual(byJob.inertiaProps.filters as AdminFailedJobFilters, {
      queue: '',
      job: 'GenerateExport',
      page: 1,
    })
  })
})

test.group('Admin — jobs : tuile du tableau de bord (#1159)', (group) => {
  group.each.setup(() => truncateDb())

  test('échecs des dernières 24 h et tâches en retard', async ({ assert }) => {
    await insertJob({ status: 'failed', finishedAt: Date.now() - MINUTE })
    await insertJob({ status: 'failed', finishedAt: Date.now() - 2 * 1440 * MINUTE })
    await insertSchedule('late', { nextRunAt: new Date(Date.now() - 60 * MINUTE) })
    await insertSchedule('ok')

    const service = await app.container.make(AdminDashboardService)
    const overview = await service.overview()
    assert.deepEqual(overview.jobs, { recentFailures: 1, lateSchedules: 1 })
  })
})
