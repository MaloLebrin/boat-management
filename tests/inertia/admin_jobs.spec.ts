import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * Écran Santé des jobs du back-office plateforme (#1159) : tâches planifiées,
 * files, jobs bloqués et liste filtrable des échecs.
 */

const visits = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/jobs', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: { get: vi.fn() },
}))

vi.mock('~/composables/use_list_filters', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/composables/use_list_filters')>()
  return {
    ...actual,
    visitList: (url: string, query: Record<string, unknown>) => {
      visits.calls.push([url, query])
    },
  }
})

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (k: string, params?: Record<string, string>) =>
      params ? `${k}(${Object.values(params).join(',')})` : k,
  }),
}))

vi.mock('~/composables/use_number_format', () => ({
  useNumberFormat: () => ({ formatNumber: (v: number) => String(v) }),
}))

vi.mock('~/composables/use_date_format', () => ({
  useDateFormat: () => ({ formatDateTime: (v: string) => `datetime:${v.slice(0, 16)}` }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template: '<a data-inertia-link :data-route="route"><slot /></a>',
    props: ['href', 'route', 'params', 'ariaCurrent'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import JobsIndex from '../../inertia/pages/admin/jobs/index.vue'
import type {
  AdminFailedJob,
  AdminJobSchedule,
  AdminJobsIndexProps,
} from '../../shared/types/admin'

function schedule(over: Partial<AdminJobSchedule> = {}): AdminJobSchedule {
  return {
    id: 'daily-purge-audit-logs',
    jobName: 'PurgeAuditLogs',
    cronExpression: '0 3 * * *',
    everyMs: null,
    timezone: 'Europe/Paris',
    paused: false,
    runCount: 12,
    lastRunAt: '2026-12-19T02:00:00.000Z',
    nextRunAt: '2026-12-20T02:00:00.000Z',
    late: false,
    recentFailures: 0,
    ...over,
  }
}

function failedJob(over: Partial<AdminFailedJob> = {}): AdminFailedJob {
  return {
    id: 'job-1',
    queue: 'emails',
    jobName: 'SendEmail',
    attempts: 5,
    failedAt: '2026-12-19T09:30:00.000Z',
    error: 'SMTP timeout',
    ...over,
  }
}

const baseProps: AdminJobsIndexProps = {
  schedules: [schedule()],
  queues: [
    {
      name: 'emails',
      pending: 4,
      delayed: 0,
      active: 1,
      failed: 2,
      oldestPendingAt: '2026-12-19T09:00:00.000Z',
      backlogged: true,
    },
  ],
  stalled: [],
  failed: {
    data: [failedJob()],
    meta: { total: 1, perPage: 25, currentPage: 1, lastPage: 1 },
  },
  facets: { queues: ['emails'], jobNames: ['SendEmail'] },
  filters: { queue: '', job: '', page: 1 },
  lateMinutes: 15,
  recentFailureHours: 24,
  failedRetentionDays: 14,
}

function mountPage(over: Partial<AdminJobsIndexProps> = {}) {
  return mount(JobsIndex, { props: { ...baseProps, ...over } })
}

describe('page admin/jobs/index', () => {
  beforeEach(() => {
    visits.calls = []
  })

  test('tâche à l’heure : cron, fuseau, passages, pas d’alerte', () => {
    const wrapper = mountPage()
    const text = wrapper.get('[data-testid="admin-jobs-schedules"]').text()
    expect(text).toContain('daily-purge-audit-logs')
    expect(text).toContain('0 3 * * * (Europe/Paris)')
    expect(text).toContain('admin.jobs.schedules.runCount(12)')
    expect(text).toContain('datetime:2026-12-19T02:00')
    expect(text).toContain('admin.jobs.schedules.badges.ok')
    expect(wrapper.find('[data-testid="admin-jobs-late-alert"]').exists()).toBe(false)
  })

  test('tâche en retard, en pause, jamais lancée, en échec, à intervalle', () => {
    const wrapper = mountPage({
      schedules: [
        schedule({ id: 'late', late: true, recentFailures: 2, lastRunAt: null }),
        schedule({ id: 'paused', paused: true }),
        schedule({ id: 'every', cronExpression: null, everyMs: 30_000 }),
      ],
    })
    expect(wrapper.get('[data-testid="admin-jobs-late-alert"]').text()).toContain(
      'admin.jobs.schedules.lateAlert(1,15)'
    )
    const late = wrapper.get('[data-schedule="late"]')
    expect(late.find('[data-testid="admin-job-late"]').exists()).toBe(true)
    expect(late.text()).toContain('admin.jobs.schedules.never')
    expect(late.get('[data-testid="admin-job-recent-failures"]').text()).toBe(
      'admin.jobs.schedules.recentFailures(2,24)'
    )
    expect(wrapper.get('[data-schedule="paused"]').text()).toContain(
      'admin.jobs.schedules.badges.paused'
    )
    expect(wrapper.get('[data-schedule="every"]').text()).toContain(
      'admin.jobs.schedules.every(30)'
    )
  })

  test('aucune tâche planifiée : message', () => {
    const wrapper = mountPage({ schedules: [] })
    expect(wrapper.text()).toContain('admin.jobs.schedules.empty')
    expect(wrapper.find('[data-testid="admin-jobs-schedules"]').exists()).toBe(false)
  })

  test('files : compteurs, file engorgée et plus ancien job en attente', () => {
    const wrapper = mountPage()
    const row = wrapper.get('[data-queue="emails"]')
    expect(row.find('[data-testid="admin-queue-backlogged"]').exists()).toBe(true)
    expect(row.text()).toContain('admin.jobs.queues.oldestPending(datetime:2026-12-19T09:00)')
    expect(
      row
        .findAll('td')
        .map((cell) => cell.text())
        .slice(1)
    ).toEqual(['4', '0', '1', '2'])

    expect(mountPage({ queues: [] }).text()).toContain('admin.jobs.queues.empty')
  })

  test('jobs bloqués : liste, ou état vide', () => {
    expect(mountPage().find('[data-testid="admin-jobs-stalled-empty"]').exists()).toBe(true)

    const wrapper = mountPage({
      stalled: [
        {
          id: 'j',
          queue: 'ai',
          jobName: 'RunAiChat',
          attempts: 1,
          acquiredAt: '2026-12-19T08:00:00.000Z',
        },
      ],
    })
    const text = wrapper.get('[data-testid="admin-jobs-stalled"]').text()
    expect(text).toContain('RunAiChat')
    expect(text).toContain('admin.jobs.stalled.acquiredAt(datetime:2026-12-19T08:00)')
  })

  test('échecs : rétention, compteur, ligne et erreur absente', () => {
    const wrapper = mountPage({
      failed: {
        data: [failedJob(), failedJob({ id: 'job-2', error: null, failedAt: null })],
        meta: { total: 2, perPage: 25, currentPage: 1, lastPage: 1 },
      },
    })
    expect(wrapper.text()).toContain('admin.jobs.failed.intro(14)')
    expect(wrapper.get('[data-testid="admin-failed-jobs-count"]').text()).toBe(
      'admin.jobs.failed.count(2,2)'
    )
    const table = wrapper.get('[data-testid="admin-failed-jobs-table"]').text()
    expect(table).toContain('SendEmail')
    expect(table).toContain('SMTP timeout')
    expect(table).toContain('admin.jobs.failed.noError')
  })

  test('aucun échec : état vide, pas de tableau', () => {
    const wrapper = mountPage({
      failed: { data: [], meta: { total: 0, perPage: 25, currentPage: 1, lastPage: 1 } },
    })
    expect(wrapper.text()).toContain('admin.jobs.failed.empty')
    expect(wrapper.find('[data-testid="admin-failed-jobs-table"]').exists()).toBe(false)
  })

  test('un filtre repart de la page 1, la pagination garde les filtres', async () => {
    const wrapper = mountPage({
      filters: { queue: '', job: 'SendEmail', page: 2 },
      failed: {
        data: [failedJob()],
        meta: { total: 60, perPage: 25, currentPage: 2, lastPage: 3 },
      },
    })
    const selects = wrapper.findAllComponents({ name: 'BaseSelect' })
    selects[0].vm.$emit('update:modelValue', 'emails')
    expect(visits.calls.at(-1)).toEqual([
      '/admin/jobs',
      { queue: 'emails', job: 'SendEmail', page: 1 },
    ])

    wrapper.findComponent({ name: 'BasePagination' }).vm.$emit('update:page', 3)
    expect(visits.calls.at(-1)).toEqual(['/admin/jobs', { queue: '', job: 'SendEmail', page: 3 }])
  })
})
