import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/** Écran Imports et exports du back-office plateforme (#1365). */

const calls = vi.hoisted(() => ({
  visits: [] as Array<[string, Record<string, unknown>]>,
  post: vi.fn(),
}))

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({ props: { path: '/admin/data-transfers', isPlatformAdmin: true } }),
  Head: { template: '<span />' },
  router: { get: vi.fn(), post: calls.post },
}))

vi.mock('~/composables/use_list_filters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/use_list_filters')>()),
  visitList: (url: string, query: Record<string, unknown>) => {
    calls.visits.push([url, query])
  },
}))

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
  useDateFormat: () => ({
    formatDate: (v: string) => `date:${v.slice(0, 10)}`,
    formatDateTime: (v: string) => `datetime:${v.slice(0, 16)}`,
  }),
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    template: '<a :data-route="route" :data-params="JSON.stringify(params ?? {})"><slot /></a>',
    props: ['href', 'route', 'params'],
  },
}))

vi.mock('~/layouts/default.vue', () => ({ default: { template: '<div><slot /></div>' } }))

import BaseConfirmModal from '../../inertia/components/base/BaseConfirmModal.vue'
import BaseSegmentedControl from '../../inertia/components/base/BaseSegmentedControl.vue'
import DataTransfersIndex from '../../inertia/pages/admin/data_transfers/index.vue'
import type {
  AdminDataTransferFilters,
  AdminDataTransferRow,
  AdminDataTransfersIndexProps,
} from '../../shared/types/admin'

const filters: AdminDataTransferFilters = { kind: 'import', state: '', q: '', page: 1 }

function row(over: Partial<AdminDataTransferRow> = {}): AdminDataTransferRow {
  return {
    id: 1,
    type: 'clients',
    state: 'failed',
    organization: { id: 42, name: 'Voiles du Port' },
    requester: { id: 7, email: 'jean@example.com' },
    rowCount: 800,
    createdAt: '2026-12-30T09:00:00.000Z',
    queuedAt: null,
    failedAt: '2026-12-30T09:05:00.000Z',
    keptUntil: '2027-01-06T09:05:00.000Z',
    failureReason: 'planLimit',
    retry: 'available',
    ...over,
  }
}

function mountPage(
  rows: AdminDataTransferRow[] = [row()],
  over: Partial<AdminDataTransfersIndexProps> = {}
) {
  return mount(DataTransfersIndex, {
    props: {
      summary: { import: { failed: 1, stalled: 0 }, export: { failed: 0, stalled: 4 } },
      transfers: {
        data: rows,
        meta: { total: rows.length, perPage: 25, currentPage: 1, lastPage: 1 },
      },
      filters,
      stalledMinutes: 15,
      ...over,
    },
  })
}

beforeEach(() => {
  calls.visits.length = 0
  calls.post.mockReset()
})

describe('page admin/data_transfers', () => {
  test('affiche les compteurs, la ligne et sa raison d’échec', () => {
    const wrapper = mountPage()

    expect(wrapper.get('[data-testid="admin-data-transfers-stat-import-failed"]').text()).toContain(
      '1'
    )
    const stalled = wrapper.get('[data-testid="admin-data-transfers-stat-export-stalled"]').text()
    expect(stalled).toContain('4')
    expect(stalled).toContain('common.tone.warning')

    const line = wrapper.get('[data-testid="admin-data-transfer-row-1"]')
    expect(line.text()).toContain('settings.import.types.clients')
    expect(line.text()).toContain('800')
    expect(line.text()).toContain('admin.dataTransfers.states.failed')
    expect(line.text()).toContain('admin.dataTransfers.failureReasons.planLimit')
    expect(line.text()).toContain('admin.dataTransfers.keptUntil(date:2027-01-06)')
    const links = line.findAll('a')
    expect(links.map((link) => link.attributes('data-route'))).toEqual([
      'admin.organizations.show',
      'admin.users.show',
    ])
  })

  test('précise ce que la liste ne montre pas, avec les seuils du code', () => {
    const scope = (wrapper: ReturnType<typeof mountPage>) =>
      wrapper.get('[data-testid="admin-data-transfers-scope"]').text()
    expect(scope(mountPage())).toBe('admin.dataTransfers.scope.import(500,7)')
    expect(scope(mountPage([], { filters: { ...filters, kind: 'export' } }))).toBe(
      'admin.dataTransfers.scope.export(5000,7)'
    )
  })

  test('la relance demande une confirmation, puis part vers la bonne route', async () => {
    const wrapper = mountPage()
    await wrapper.get('[data-testid="admin-data-transfer-retry-1"]').trigger('click')
    expect(calls.post).not.toHaveBeenCalled()

    const modal = wrapper.getComponent(BaseConfirmModal)
    expect(modal.props('open')).toBe(true)
    modal.vm.$emit('confirm')
    expect(calls.post).toHaveBeenCalledTimes(1)
    expect(calls.post.mock.calls[0][0]).toBe('/admin/data-transfers/imports/1/retry')
    expect(calls.post.mock.calls[0][2]).toMatchObject({ preserveScroll: true })
  })

  test('un export se relance sur sa propre route', async () => {
    const wrapper = mountPage([row({ id: 9, type: 'fec', failureReason: null })], {
      filters: { ...filters, kind: 'export' },
    })
    expect(wrapper.text()).toContain('settings.exports.types.fec')
    await wrapper.get('[data-testid="admin-data-transfer-retry-9"]').trigger('click')
    wrapper.getComponent(BaseConfirmModal).vm.$emit('confirm')
    expect(calls.post.mock.calls[0][0]).toBe('/admin/data-transfers/exports/9/retry')
  })

  test('pas de bouton quand la relance est impossible ou sans objet', () => {
    const wrapper = mountPage([
      row({ id: 1, state: 'awaitingConfirmation', retry: null }),
      row({ id: 2, state: 'stalled', retry: 'jobInQueue' }),
      row({ id: 3, retry: 'requesterUnavailable', requester: null }),
    ])
    const action = (id: number) =>
      wrapper.get(
        `[data-testid="admin-data-transfer-row-${id}"] [data-testid="admin-data-transfer-action"]`
      )

    expect(wrapper.findAll('[data-testid^="admin-data-transfer-retry-"]')).toHaveLength(0)
    expect(action(1).text()).toBe('')
    expect(action(2).get('a').attributes('data-route')).toBe('admin.jobs.index')
    expect(action(3).text()).toBe('admin.dataTransfers.retry.requesterUnavailable')
    expect(wrapper.get('[data-testid="admin-data-transfer-row-3"]').text()).toContain(
      'admin.dataTransfers.deletedUser'
    )
  })

  test('changer de nature remet l’état et la page à zéro', async () => {
    const wrapper = mountPage([], { filters: { ...filters, state: 'failed', q: 'port', page: 3 } })
    wrapper.getComponent(BaseSegmentedControl).vm.$emit('update:modelValue', 'export')
    await wrapper.get('select').setValue('stalled')

    expect(calls.visits.map(([url]) => url)).toEqual([
      '/admin/data-transfers',
      '/admin/data-transfers',
    ])
    expect(calls.visits[0][1]).toMatchObject({ kind: 'export', state: '', q: 'port', page: 1 })
    expect(calls.visits[1][1]).toMatchObject({ state: 'stalled', page: 1 })
  })

  test('changer de page garde les filtres ; état vide sans tableau', async () => {
    const wrapper = mountPage([row()], {
      filters: { ...filters, state: 'failed' },
      transfers: { data: [row()], meta: { total: 60, perPage: 25, currentPage: 1, lastPage: 3 } },
    })
    const next = wrapper.findAll('button').find((button) => button.text() === 'Next')
    await next?.trigger('click')
    expect(calls.visits).toEqual([
      ['/admin/data-transfers', { ...filters, state: 'failed', page: 2 }],
    ])

    const empty = mountPage([])
    expect(empty.text()).toContain('admin.dataTransfers.empty.import')
    expect(empty.find('[data-testid="admin-data-transfers-table"]').exists()).toBe(false)
  })
})
