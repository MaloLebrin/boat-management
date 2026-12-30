import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import BoatShowPageService from '#services/boat_show_page_service'
import BoatPolicy from '#policies/boat_policy'
import InstrumentSourcePolicy from '#policies/instrument_source_policy'
import type Boat from '#models/boat'
import type User from '#models/user'

type Stub = (...args: unknown[]) => unknown

interface Options {
  /** Réponse de `bouncer.with(Policy).allows(action)` — `true` par défaut. */
  allows?: (policy: unknown, action: string) => boolean
  organization?: { plan: string } | null
  instrumentsEnabled?: boolean
  pricingEnabled?: boolean
  qs?: Record<string, unknown>
  /** Retient les lectures initiales tant que `release()` n'est pas appelé. */
  gated?: boolean
  overrides?: Record<string, Stub>
}

const SOURCE = { id: 5, enabled: true }

function makeBoat(): Boat {
  return {
    id: 42,
    organizationId: 7,
    name: 'Liberté',
    homePort: 'Nice',
    createdAt: DateTime.fromISO('2026-07-04T10:00:00.000Z'),
    updatedAt: DateTime.fromISO('2026-07-04T12:00:00.000Z'),
    engines: [],
    sails: [],
    rig: null,
    safetyEquipment: [],
    genericEquipment: [],
    spot: null,
  } as unknown as Boat
}

function makeHarness(options: Options = {}) {
  const calls: string[] = []
  let release: () => void = () => {}
  const gate = options.gated
    ? new Promise<void>((resolve) => {
        release = resolve
      })
    : Promise.resolve()

  /** Lecture initiale : tracée à l'appel, résolue une fois la barrière levée. */
  const read =
    (name: string, value: unknown): Stub =>
    async (...args: unknown[]) => {
      calls.push(name)
      await gate
      return typeof value === 'function' ? (value as Stub)(...args) : value
    }
  const stub = (name: string, value: unknown) => options.overrides?.[name] ?? read(name, value)

  const organization = options.organization === undefined ? { plan: 'pro' } : options.organization
  const user = {
    id: 1,
    organizationId: organization ? 7 : null,
    organization,
    load: async (relation: string) => {
      calls.push(`user.load:${relation}`)
    },
  } as unknown as User
  const boat = makeBoat()

  const deps = {
    boatService: { getPositionHistory: stub('positionHistory', []) },
    maintenanceService: {
      listForBoat: stub('maintenanceEvents', []),
      historySummaryForBoat: stub('maintenanceSummary', {
        total: 0,
        recentEventCount: 0,
        recentPartCount: 0,
      }),
    },
    taskService: {
      listForBoat: stub('maintenanceTasks', []),
      listAssignees: stub('maintenanceAssignees', [{ id: 3, fullName: 'Ada' }]),
    },
    sheetService: { listForBoat: stub('maintenanceSheets', []) },
    incidentService: {
      listForBoat: stub('incidents', []),
      countForBoat: stub('incidentsCount', 0),
    },
    fuelLogService: {
      listForBoat: stub('fuelLogs', []),
      summaryForBoat: stub('fuelSummary', { total: 0, totalLiters: 0 }),
    },
    mediaService: { listForEntity: stub('media', []) },
    aiAnalysisService: { getLatestBoatSuggestions: stub('aiSuggestions', null) },
    portService: {
      findIdByName: stub('homePortId', 12),
      listNamesForOrg: stub('portOptions', [{ id: 12, name: 'Nice', extra: true }]),
    },
    quotaService: {
      canConnectInstruments: () => options.instrumentsEnabled ?? false,
      canExport: () => true,
      canManagePricing: stub('pricingEnabled', options.pricingEnabled ?? true),
    },
    documentService: { listForBoat: stub('boatDocuments', []) },
    crewService: { listOptionsForOrganization: stub('crewMemberOptions', []) },
    navigationLogService: {
      listForBoat: stub('navigationLogs', []),
      countForBoat: stub('navigationLogsCount', 0),
    },
    pricingService: { getForBoat: stub('pricing', null) },
    equipmentActionService: { listForBoat: stub('equipmentActions', []) },
    engineCatalogService: {
      formProps: stub('engineCatalog', (brandId: unknown) => ({
        engineBrands: [],
        engineCatalogBrandId: brandId ?? null,
        engineCatalogModels: [],
      })),
    },
    equipmentCatalogService: {
      formProps: stub('equipmentCatalog', (brandId: unknown) => ({
        equipmentBrands: [],
        equipmentCatalogBrandId: brandId ?? null,
        equipmentCatalogModels: [],
      })),
    },
    sailLoftService: { formProps: stub('sailLofts', { sailLofts: [], sailCatalogLoftId: null }) },
    safetyComplianceService: { forBoat: () => ({ zone: null }) },
    availabilityService: { summaryForBoat: stub('availability', { status: 'available' }) },
    statusService: { listHistory: stub('statusHistory', []) },
    instrumentSourceService: { findForBoat: stub('instrumentSource', SOURCE) },
    instrumentInventoryService: { listForSource: stub('inventory', []) },
    telemetryReadService: {
      tabProps: stub('telemetryTab', { source: 'tab' }),
      series: stub('series', { range: '24h', series: { a: [] } }),
    },
    instrumentAlertService: { openForBoat: stub('openAlerts', ['alert']) },
    instrumentAlertRuleService: { listForBoat: stub('alertRules', ['rule']) },
    batteryService: { list: stub('batteries', []) },
    tankService: { list: stub('tanks', []) },
    objectTagService: {
      options: stub('tagOptions', []),
      tagsForAll: stub('equipmentTags', {}),
      tagsFor: stub('deviceTags', new Map()),
    },
  }

  // Les faux sont rangés par **nom** de paramètre du constructeur : un
  // paramètre ajouté, retiré ou déplacé ne décale pas silencieusement les autres.
  const names = /constructor\(([^)]*)\)/
    .exec(BoatShowPageService.toString())![1]!
    .split(',')
    .map((name) => name.trim())
  const missing = names.filter((name) => !(name in deps))
  if (missing.length > 0 || names.length !== Object.keys(deps).length) {
    throw new Error(`BoatShowPageService dependencies out of sync: ${missing.join(', ')}`)
  }
  const args = names.map((name) => deps[name as keyof typeof deps])

  const service = new (BoatShowPageService as unknown as new (
    ...args: unknown[]
  ) => BoatShowPageService)(...args)

  const ctx = {
    bouncer: {
      with: (policy: unknown) => ({
        allows: async (action: string) => {
          calls.push('allows')
          await gate
          return options.allows ? options.allows(policy, action) : true
        },
      }),
    },
    inertia: {
      defer: (fn: Stub, group: string) => ({ kind: 'defer', fn, group }),
      optional: (fn: Stub) => ({ kind: 'optional', fn }),
    },
    request: { qs: () => options.qs ?? {} },
    i18n: { locale: 'fr', t: (key: string) => key },
  } as never

  return { service, user, boat, ctx, calls, release: () => release() }
}

interface Lazy {
  kind: string
  group?: string
  fn: () => Promise<unknown>
}
const lazy = (props: object, name: string) => (props as Record<string, Lazy>)[name]!

const INITIAL_READS = [
  'allows',
  'media',
  'positionHistory',
  'homePortId',
  'pricing',
  'pricingEnabled',
  'engineCatalog',
  'equipmentCatalog',
  'sailLofts',
  'availability',
  'statusHistory',
  'batteries',
  'tanks',
]
/** Lue après le lot initial : il lui faut les identifiants des batteries et réservoirs (#1329). */
const TAGS_READ = 'equipmentTags'

test.group('BoatShowPageService (unit)', () => {
  test('renders exactly the props of the boats/show page', async ({ assert }) => {
    const { service, user, boat, ctx } = makeHarness()

    const { props } = await service.build(user, boat, ctx)

    assert.sameMembers(Object.keys(props), [
      'availability',
      'batteries',
      'tanks',
      'statusHistory',
      'boat',
      'canManageMaintenance',
      'canManageEquipment',
      'canManageDocuments',
      'canExport',
      'pricing',
      'pricingEnabled',
      'canManagePricing',
      'canManageEquipmentActions',
      'canDeleteEquipmentActions',
      'canCreateIncidents',
      'canEditIncidents',
      'canDeleteIncidents',
      'canCreateFuelLogs',
      'canDeleteFuelLogs',
      'canCreateNavigationLogs',
      'canUpdateNavigationLogs',
      'canDeleteNavigationLogs',
      'positionHistory',
      'latestGpsPosition',
      'homePortId',
      'initialTab',
      'safetyCompliance',
      'engineBrands',
      'engineCatalogBrandId',
      'engineCatalogModels',
      'equipmentBrands',
      'equipmentCatalogBrandId',
      'equipmentCatalogModels',
      'sailLofts',
      'sailCatalogLoftId',
      'maintenanceEvents',
      'maintenanceEventsWindow',
      'maintenanceTasks',
      'maintenanceAssignees',
      'maintenanceSheets',
      'boatDocuments',
      'equipmentActions',
      'aiSuggestions',
      'tagOptions',
      'navigationLogs',
      'navigationLogsWindow',
      'fuelLogs',
      'fuelLogsWindow',
      'incidents',
      'incidentsWindow',
      'portOptions',
      'crewMemberOptions',
      'instruments',
      'mappingProposals',
      'inventory',
      'instrumentSeries',
    ])
  })

  test('starts every initial read in one batch, after loading the organization', async ({
    assert,
  }) => {
    const { service, user, boat, ctx, calls, release } = makeHarness({
      gated: true,
      instrumentsEnabled: true,
    })

    const pending = service.build(user, boat, ctx)
    // Aucune lecture n'est encore résolue : tout ce qui est tracé ici a été
    // lancé sans attendre le résultat d'une autre.
    await new Promise((resolve) => setImmediate(resolve))

    assert.equal(calls[0], 'user.load:organization')
    assert.sameMembers([...new Set(calls.slice(1))], [...INITIAL_READS, 'instrumentSource'])
    assert.lengthOf(
      calls.filter((call) => call === 'allows'),
      13
    )

    release()
    await pending
    assert.equal(calls.at(-1), TAGS_READ)
    assert.lengthOf(
      calls.filter((call) => call === TAGS_READ),
      1
    )
  })

  test('reads no tab data during the initial build', async ({ assert }) => {
    const { service, user, boat, ctx, calls } = makeHarness()

    await service.build(user, boat, ctx)

    assert.sameMembers([...new Set(calls.slice(1))], [...INITIAL_READS, TAGS_READ])
  })

  test('groups the deferred props as the page expects', async ({ assert }) => {
    const { service, user, boat, ctx } = makeHarness()

    const { props } = await service.build(user, boat, ctx)

    const groups: Record<string, string[]> = {}
    for (const [name, value] of Object.entries(props as unknown as Record<string, Lazy>)) {
      if (value?.kind === 'defer') (groups[value.group!] ??= []).push(name)
    }
    assert.deepEqual(groups, {
      maintenance: [
        'maintenanceEvents',
        'maintenanceEventsWindow',
        'maintenanceTasks',
        'maintenanceAssignees',
        'maintenanceSheets',
        'boatDocuments',
        'equipmentActions',
        'aiSuggestions',
        'tagOptions',
      ],
      navigation: [
        'navigationLogs',
        'navigationLogsWindow',
        'fuelLogs',
        'fuelLogsWindow',
        'incidents',
        'incidentsWindow',
        'portOptions',
        'crewMemberOptions',
      ],
      instruments: ['instruments', 'mappingProposals', 'inventory'],
    })
    assert.equal(lazy(props, 'instrumentSeries').kind, 'optional')
  })

  test('derives equipment, document and pricing rights from the edit right', async ({ assert }) => {
    const denied = makeHarness({
      allows: (policy, action) => !(policy === BoatPolicy && action === 'edit'),
    })
    const { props } = await denied.service.build(denied.user, denied.boat, denied.ctx)

    assert.isFalse(props.canManageMaintenance)
    assert.isFalse(props.canManageEquipment)
    assert.isFalse(props.canManageDocuments)
    assert.isTrue(props.pricingEnabled)
    assert.isFalse(props.canManagePricing)
    assert.isTrue(props.canCreateIncidents)

    const allowed = makeHarness()
    const result = await allowed.service.build(allowed.user, allowed.boat, allowed.ctx)
    assert.isTrue(result.props.canManagePricing)

    const noModule = makeHarness({ pricingEnabled: false })
    const off = await noModule.service.build(noModule.user, noModule.boat, noModule.ctx)
    assert.isFalse(off.props.canManagePricing)
  })

  test('passes the query string to the catalogues and the tab', async ({ assert }) => {
    const { service, user, boat, ctx } = makeHarness({
      qs: { engineBrandId: '4', equipmentBrandId: '9', tab: 'history' },
    })

    const { props } = await service.build(user, boat, ctx)

    assert.equal(props.engineCatalogBrandId, '4')
    assert.equal(props.equipmentCatalogBrandId, '9')
    assert.equal(props.initialTab, 'history')
    assert.equal(props.homePortId, 12)
  })

  test('a user without organization gets no plan-gated feature', async ({ assert }) => {
    const { service, user, boat, ctx, calls } = makeHarness({ organization: null })

    const { props, instrumentSource } = await service.build(user, boat, ctx)

    assert.isFalse(props.canExport)
    assert.isFalse(props.pricingEnabled)
    assert.isNull(instrumentSource)
    assert.notInclude(calls, 'pricingEnabled')
    assert.deepEqual(await lazy(props, 'aiSuggestions').fn(), { analyzed: false, suggestions: [] })
  })

  test('does not read the instrument source when the plan has no instruments', async ({
    assert,
  }) => {
    const { service, user, boat, ctx, calls } = makeHarness({
      allows: (policy) => policy !== InstrumentSourcePolicy,
    })

    const { props, instrumentSource } = await service.build(user, boat, ctx)

    assert.isNull(instrumentSource)
    assert.notInclude(calls, 'instrumentSource')
    const tab = (await lazy(props, 'instruments').fn()) as { can: unknown }
    assert.deepEqual(tab.can, { manage: false, ingest: false })
    assert.deepEqual(await lazy(props, 'mappingProposals').fn(), { proposals: [] })
    assert.deepEqual(await lazy(props, 'inventory').fn(), { devices: [] })
    assert.deepEqual(await lazy(props, 'instrumentSeries').fn(), { range: '24h', series: {} })
    assert.notInclude(calls, 'telemetryTab')
  })

  test('returns the instrument source and feeds the instruments tab', async ({ assert }) => {
    const { service, user, boat, ctx } = makeHarness({ instrumentsEnabled: true })

    const { props, instrumentSource } = await service.build(user, boat, ctx)

    assert.equal(instrumentSource, SOURCE as never)
    assert.deepEqual(await lazy(props, 'instruments').fn(), {
      source: 'tab',
      rules: ['rule'],
      openAlerts: ['alert'],
    })
    assert.deepEqual(await lazy(props, 'mappingProposals').fn(), { proposals: [] })
    assert.deepEqual(await lazy(props, 'inventory').fn(), { devices: [] })
  })

  test('deferred callbacks read their own service on demand', async ({ assert }) => {
    const { service, user, boat, ctx, calls } = makeHarness({
      overrides: {
        aiSuggestions: async () => ({ responseText: '[{"title":"Vidange"}]' }),
      },
    })
    const { props } = await service.build(user, boat, ctx)
    calls.length = 0

    assert.deepEqual(await lazy(props, 'maintenanceAssignees').fn(), [{ id: 3, fullName: 'Ada' }])
    assert.deepEqual(await lazy(props, 'portOptions').fn(), [{ id: 12, name: 'Nice' }])
    assert.deepEqual(await lazy(props, 'aiSuggestions').fn(), {
      analyzed: true,
      suggestions: [{ title: 'Vidange' }],
    })
    assert.deepEqual(await lazy(props, 'navigationLogs').fn(), [])
    assert.deepEqual(calls, [
      'maintenanceAssignees',
      'portOptions',
      'navigationLogs',
      'navigationLogsCount',
    ])
  })

  test('a bounded history and its window share a single read (#1069)', async ({ assert }) => {
    const { service, user, boat, ctx, calls } = makeHarness({
      overrides: { fuelSummary: async () => ({ total: 120, totalLiters: 840 }) },
    })
    const { props } = await service.build(user, boat, ctx)
    calls.length = 0

    const [rows, window] = await Promise.all([
      lazy(props, 'fuelLogs').fn(),
      lazy(props, 'fuelLogsWindow').fn(),
    ])

    assert.deepEqual(rows, [])
    assert.deepEqual(window, {
      limit: 50,
      total: 120,
      hasMore: true,
      nextLimit: 100,
      totalLiters: 840,
    })
    assert.deepEqual(calls, ['fuelLogs'])
  })
})
