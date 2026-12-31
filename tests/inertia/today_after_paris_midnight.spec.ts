import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSSRApp, nextTick, type Component } from 'vue'
import type { BoatMaintenanceEventRow, MaintenanceTaskRow } from '../../inertia/types/boat_show'

/**
 * « Aujourd'hui » juste après minuit à Paris, quand UTC est encore à la veille.
 * Les écrans prennent le jour du navigateur, sans écart d'hydratation avec un
 * serveur dans un autre fuseau.
 */

const { stub, page } = vi.hoisted(() => ({
  stub: { default: { template: '<div />' } },
  page: { props: { appT: {}, locale: 'fr', errors: {}, organizationCurrency: 'EUR' } },
}))

vi.mock('@inertiajs/vue3', async () => {
  const { reactive } = await import('vue')
  return {
    Head: { template: '<div />' },
    router: { post: vi.fn(), put: vi.fn() },
    usePage: () => page,
    useForm: (data: Record<string, unknown>) =>
      reactive({ ...data, errors: {}, processing: false, resetAndClearErrors: vi.fn() }),
  }
})
vi.mock('~/components/boats/maintenance/BoatMaintenanceTaskModal.vue', () => stub)
vi.mock('~/components/boats/maintenance/BoatMaintenanceTasksPanel.vue', () => stub)
vi.mock('~/components/boats/maintenance/BoatTaskActions.vue', () => stub)
vi.mock('~/components/boats/maintenance/MaintenanceTaskQuickAdd.vue', () => stub)
vi.mock('~/components/boats/show/modals/BoatMaintenanceEventModal.vue', () => stub)
vi.mock('~/components/boats/show/BoatShowHeaderActions.vue', () => stub)
vi.mock('~/components/boats/show/BoatShowTabContent.vue', () => stub)
vi.mock('~/components/boats/show/BoatSimulatorCard.vue', () => stub)
vi.mock('~/components/boats/show/availability/BoatAvailabilityBanner.vue', () => stub)
vi.mock('~/components/boats/show/availability/BoatAvailabilityControl.vue', () => stub)
vi.mock('~/components/boats/show/tabs/overview/BoatOverviewAiPanel.vue', () => stub)
vi.mock('~/components/boats/show/tabs/overview/BoatOverviewPhotoStrip.vue', () => stub)
vi.mock('~/components/boats/show/tabs/overview/BoatOverviewPositionCard.vue', () => stub)
vi.mock('~/components/boats/show/tabs/overview/BoatOverviewSpecsCard.vue', () => stub)
vi.mock('~/components/invoices/InvoiceLinesEditor.vue', () => stub)
vi.mock('~/components/invoices/InvoiceTotalsPreview.vue', () => stub)

import EquipmentTasksSection from '../../inertia/components/boats/maintenance/EquipmentTasksSection.vue'
import BoatMaintenanceSheetsPanel from '../../inertia/components/boats/sheets/BoatMaintenanceSheetsPanel.vue'
import BoatShowTabHistory from '../../inertia/components/boats/show/tabs/BoatShowTabHistory.vue'
import BoatShowTabOverview from '../../inertia/components/boats/show/tabs/BoatShowTabOverview.vue'
import BoatShowTabTasks from '../../inertia/components/boats/show/tabs/BoatShowTabTasks.vue'
import EngineShowTabMaintenance from '../../inertia/components/engines/show/tabs/EngineShowTabMaintenance.vue'
import BoatShow from '../../inertia/pages/boats/show.vue'
import InvoiceForm from '../../inertia/pages/invoices/form.vue'
import { mountPage } from '../../inertia/utils/hydration'

const initialZone = process.env.TZ

function setClock(instant: string, zone: string) {
  process.env.TZ = zone
  vi.setSystemTime(new Date(instant))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  if (initialZone === undefined) delete process.env.TZ
  else process.env.TZ = initialZone
})

const boat = {
  id: 13,
  name: 'Aventura',
  engines: [],
  sails: [],
  rig: null,
  safetyEquipment: [],
  genericEquipment: [],
  positionHistory: [],
}

function taskDue(dueAt: string): MaintenanceTaskRow {
  return {
    id: 1,
    subject: 'boat',
    title: 'Vidange',
    notes: null,
    status: 'open',
    dueAt,
    dueEngineHours: null,
  } as MaintenanceTaskRow
}

function eventOn(id: number, performedAt: string) {
  return { id, subject: 'boat', title: 'Carénage', performedAt, parts: [] }
}

function equipmentProps(dueAt: string) {
  return {
    boatId: 13,
    equipmentRef: { type: 'safety', id: 30 },
    equipment: { engines: [], sails: [], rig: null, safetyEquipment: [], genericEquipment: [] },
    tasks: [taskDue(dueAt)],
    permissions: { canCreate: false, canEdit: false, canDelete: false },
  }
}

function render(component: Component, props: Record<string, unknown>) {
  return mount(component, { props, global: { stubs: { teleport: true, transition: true } } })
}

const badgeVariant = (wrapper: ReturnType<typeof render>) =>
  wrapper.findAllComponents({ name: 'BaseBadge' }).map((badge) => badge.props('variant'))

describe.each([
  {
    season: 'hiver, 00:30',
    now: '2026-01-15T23:30:00Z',
    today: '2026-01-16',
    tomorrow: '2026-01-17',
    soonLimit: '2026-02-15',
    afterSoon: '2026-02-16',
    yearAgo: '2025-01-16',
    beforeYearAgo: '2025-01-15',
  },
  {
    season: 'été, 01:30',
    now: '2026-07-14T23:30:00Z',
    today: '2026-07-15',
    tomorrow: '2026-07-16',
    soonLimit: '2026-08-14',
    afterSoon: '2026-08-15',
    yearAgo: '2025-07-15',
    beforeYearAgo: '2025-07-14',
  },
])('juste après minuit à Paris ($season)', (day) => {
  beforeEach(() => setClock(day.now, 'Europe/Paris'))

  test('EquipmentTasksSection : la tâche du jour est signalée', () => {
    expect(badgeVariant(render(EquipmentTasksSection, equipmentProps(day.today)))).toEqual([
      'warning',
    ])
    expect(badgeVariant(render(EquipmentTasksSection, equipmentProps(day.tomorrow)))).toEqual([
      'neutral',
    ])
  })

  test('BoatShowTabTasks : retard au jour même, « bientôt » jusqu’à 30 jours', () => {
    const counts = (dueAt: string) =>
      render(BoatShowTabTasks, {
        boat,
        maintenanceTasks: [taskDue(dueAt)],
        canManageMaintenance: false,
      })
        .findComponent({ name: 'BoatTasksFilterPills' })
        .props('counts')

    expect(counts(day.today)).toMatchObject({ overdue: 1, soon: 0, planned: 0 })
    expect(counts(day.tomorrow)).toMatchObject({ overdue: 0, soon: 1, planned: 0 })
    expect(counts(day.soonLimit)).toMatchObject({ overdue: 0, soon: 1, planned: 0 })
    expect(counts(day.afterSoon)).toMatchObject({ overdue: 0, soon: 0, planned: 1 })
  })

  test("BoatShowTabOverview : l'alerte de retard inclut la tâche du jour", () => {
    const wrapper = render(BoatShowTabOverview, {
      boat,
      maintenanceTasks: [taskDue(day.today)],
      maintenanceEvents: [],
      canManage: false,
      aiSuggestions: null,
    })
    expect(wrapper.findComponent({ name: 'BoatOverdueAlert' }).props('overdueTasks')).toHaveLength(
      1
    )
    expect(wrapper.findComponent({ name: 'BoatOverviewKpiRow' }).props('todayIso')).toBe(day.today)
  })

  test('EngineShowTabMaintenance : la tâche du jour est en retard', () => {
    const tasks = [taskDue(day.today)]
    const wrapper = render(EngineShowTabMaintenance, {
      boat,
      engine: { id: 7, hours: null },
      maintenanceEvents: [],
      openTasks: tasks,
      sortedOpenTasks: tasks,
      totalParts: 0,
      taskEquipment: boat,
      taskPermissions: { canCreate: false, canEdit: false, canDelete: false },
      eventsByYearMonth: {},
    })
    expect(badgeVariant(wrapper)).toEqual(['warning'])
  })

  test('boats/show : le badge du bateau passe à « urgent »', () => {
    const wrapper = render(BoatShow, {
      boat,
      maintenanceTasks: [taskDue(day.today)],
      positionHistory: [],
      batteries: [],
      tanks: [],
      statusHistory: [],
    })
    expect(badgeVariant(wrapper)).toContain('warning')
  })

  test('BoatShowTabHistory : le seuil des 12 mois part du jour local', () => {
    const events = [eventOn(1, day.yearAgo), eventOn(2, day.beforeYearAgo)]
    const wrapper = render(BoatShowTabHistory, {
      boat,
      maintenanceEvents: events as unknown as BoatMaintenanceEventRow[],
      canManageMaintenance: false,
      canExport: false,
    })
    expect(wrapper.findAll('dd').map((dd) => dd.text())).toEqual(['1', '0'])
  })

  test('BoatMaintenanceSheetsPanel : la date est préremplie au jour local', async () => {
    const wrapper = render(BoatMaintenanceSheetsPanel, { boat, sheets: [], canManage: true })
    await wrapper.find('button').trigger('click')
    const input = wrapper.find<HTMLInputElement>('input[name="performedAt"]')
    expect(input.element.value).toBe(day.today)
  })

  test("invoices/form : la date d'émission est le jour local", () => {
    const wrapper = render(InvoiceForm, { invoice: null, clientOptions: [] })
    const input = wrapper.find<HTMLInputElement>('input[name="issuedAt"]')
    expect(input.element.value).toBe(day.today)
  })
})

test('BoatMaintenanceSheetsPanel : un écran resté ouvert suit le passage de minuit', async () => {
  setClock('2026-01-15T22:30:00Z', 'Europe/Paris')
  const wrapper = render(BoatMaintenanceSheetsPanel, { boat, sheets: [], canManage: true })
  setClock('2026-01-15T23:30:00Z', 'Europe/Paris')
  await wrapper.find('button').trigger('click')
  const input = wrapper.find<HTMLInputElement>('input[name="performedAt"]')
  expect(input.element.value).toBe('2026-01-16')
})

describe('hydratation : serveur et navigateur à des jours différents', () => {
  const NOW = '2026-01-15T23:30:00Z'

  async function renderOnServer(component: Component, props: object, zone: string) {
    setClock(NOW, zone)
    vi.stubGlobal('window', undefined)
    try {
      return await renderToString(createSSRApp(component, { ...props }))
    } finally {
      vi.unstubAllGlobals()
    }
  }

  async function hydrate(html: string, component: Component, props: object, zone: string) {
    setClock(NOW, zone)
    const el = document.createElement('div')
    el.innerHTML = html
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const app = createSSRApp(component, { ...props })
    mountPage(el, () => app.mount(el))
    await nextTick()
    const logs = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
    return { el, logs, unmount: () => app.unmount() }
  }

  test.each([
    ['UTC', 'Europe/Paris', '2026-01-16'],
    ['Europe/Paris', 'Europe/Paris', '2026-01-16'],
    ['Europe/Paris', 'America/New_York', '2026-01-15'],
  ])('serveur %s, navigateur %s', async (serverZone, browserZone, localDay) => {
    const tasks = equipmentProps('2026-01-16')
    const badges = await renderOnServer(EquipmentTasksSection, tasks, serverZone)
    const section = await hydrate(badges, EquipmentTasksSection, tasks, browserZone)
    expect(section.logs).not.toMatch(/Hydration/)

    // Après l'hydratation, le badge est celui d'un montage direct dans le navigateur.
    const fresh = render(EquipmentTasksSection, tasks)
    const badge = '[data-testid="equipment-open-tasks"] span'
    expect(section.el.querySelector(badge)!.className).toBe(fresh.find(badge).element.className)
    section.unmount()

    const form = { invoice: null, clientOptions: [] }
    const html = await renderOnServer(InvoiceForm, form, serverZone)
    expect(html).toContain('value="2026-01-15"')
    const invoice = await hydrate(html, InvoiceForm, form, browserZone)
    expect(invoice.logs).not.toMatch(/Hydration/)
    expect(invoice.el.querySelector<HTMLInputElement>('[name="issuedAt"]')!.value).toBe(localDay)
    invoice.unmount()
  })
})
