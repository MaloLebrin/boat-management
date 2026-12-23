import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSSRApp, type Component } from 'vue'

/**
 * Année et jour d'une date sans heure (#1199) : `new Date('2026-01-01')` vaut
 * minuit UTC, donc `getFullYear()` rendait 2025 et `getDate()` 31 à l'ouest de
 * UTC. Le fuseau est imposé ici : sous `TZ=UTC` (CI), l'ancien code passait.
 */

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({
    props: { appT: { 'boats.engineShow.installedIn': 'Installé en {year}' }, locale: 'fr' },
  }),
  Head: { template: '<i />' },
  router: { patch: vi.fn(), post: vi.fn(), get: vi.fn(), on: vi.fn(() => () => {}) },
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Form: { template: '<form><slot :processing="false" :errors="{}" /></form>' },
  Link: { template: '<a><slot /></a>' },
}))

import BoatShowTabHistory from '../../inertia/components/boats/show/tabs/BoatShowTabHistory.vue'
import EngineShowTabSpecs from '../../inertia/components/engines/show/tabs/EngineShowTabSpecs.vue'
import MaintenanceHistoryTimeline from '../../inertia/components/maintenance/MaintenanceHistoryTimeline.vue'
import EngineShow from '../../inertia/pages/boats/engine_show.vue'
import { mountPage } from '../../inertia/utils/hydration'

const FIRST_OF_JANUARY = '2026-01-01'
const ZONES = ['America/Los_Angeles', 'UTC', 'Pacific/Auckland']
const initialZone = process.env.TZ

const event = {
  id: 1,
  boatId: 1,
  boatName: 'Bora Bora',
  subject: 'boat',
  title: 'Carénage',
  notes: null,
  performedAt: FIRST_OF_JANUARY,
  engineCaption: null,
  sailCaption: null,
  boatEngineId: null,
  boatSailId: null,
  boatRigId: null,
  boatSafetyEquipmentId: null,
  parts: [],
  totalCost: null,
}

const engine = {
  id: 7,
  kind: 'outboard',
  fuel: 'essence',
  strokeType: null,
  family: null,
  brand: 'Yamaha',
  model: 'F40',
  serialNumber: null,
  manufacturedAt: FIRST_OF_JANUARY,
  powerHp: null,
  hours: null,
  installHours: null,
  status: 'operational',
  notes: null,
  documents: [],
  photos: [],
  parts: [],
}

const boat = { id: 1, name: 'Bora Bora', engines: [], sails: [] }

const enginePageProps = {
  boat,
  engine,
  maintenanceEvents: [],
  maintenanceTasks: [],
  taskEquipment: { engines: [], sails: [], rig: null, safetyEquipments: [], genericEquipments: [] },
  taskPermissions: {},
  diagnosticCheckedStepKeys: null,
  canManage: false,
  canReportIncident: false,
}

/** Texte de tous les éléments `selector`, sans blancs autour. */
function texts(component: Component, props: object, selector: string): string[] {
  const wrapper = mount(component, {
    props: props as never,
    global: { stubs: { teleport: true, transition: true } },
  })
  const found = wrapper.findAll(selector).map((node) => node.text())
  wrapper.unmount()
  return found
}

beforeEach(() => {
  process.env.TZ = 'UTC'
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  if (initialZone === undefined) delete process.env.TZ
  else process.env.TZ = initialZone
})

describe.each(ZONES)('1er janvier affiché dans le fuseau %s (#1199)', (zone) => {
  beforeEach(() => {
    process.env.TZ = zone
  })

  test('historique du bateau : jour 1, sous janvier 2026', () => {
    const props = {
      boat,
      maintenanceEvents: [event],
      canManageMaintenance: false,
      canExport: false,
    }
    expect(texts(BoatShowTabHistory, props, 'h3')).toContain('janvier 2026')
    expect(texts(BoatShowTabHistory, props, 'li div.w-10')).toEqual(['1'])
  })

  test('chronologie de maintenance : jour 1, sous janvier 2026', () => {
    const props = { events: [event] }
    expect(texts(MaintenanceHistoryTimeline, props, 'h2')).toEqual(['janvier 2026'])
    expect(texts(MaintenanceHistoryTimeline, props, 'p.text-2xl')).toEqual(['1'])
  })

  test("caractéristiques du moteur : année d'installation 2026", () => {
    const props = { boat, engine, openTasks: [], canManage: false }
    expect(texts(EngineShowTabSpecs, props, 'dd')).toContain('2026')
  })

  test('en-tête de la fiche moteur : « Installé en 2026 »', () => {
    const wrapper = mount(EngineShow, {
      props: enginePageProps as never,
      shallow: true,
      global: { stubs: { EngineShowHeaderMeta: false } },
    })
    expect(wrapper.find('header').text()).toContain('Installé en 2026')
    wrapper.unmount()
  })
})

test("le jour rendu par le serveur (UTC) s'hydrate sans écart à l'ouest de UTC", async () => {
  const props = { events: [event] }
  vi.stubGlobal('window', undefined)
  const html = await renderToString(createSSRApp(MaintenanceHistoryTimeline, props))
  vi.unstubAllGlobals()

  process.env.TZ = 'America/Los_Angeles'
  const el = document.createElement('div')
  el.innerHTML = html
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const app = createSSRApp(MaintenanceHistoryTimeline, props)
  mountPage(el, () => app.mount(el))

  const logs = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
  expect(logs).not.toMatch(/Hydration/)
  expect(el.querySelector('p.text-2xl')?.textContent).toBe('1')
  app.unmount()
})
