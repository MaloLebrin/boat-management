import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, ref } from 'vue'

vi.mock('@inertiajs/vue3', () => ({
  Head: { template: '<div><slot /></div>' },
  usePage: () => ({ props: { appT: {}, locale: 'en' } }),
  router: { patch: vi.fn(), post: vi.fn() },
}))

vi.mock('@adonisjs/inertia/vue', () => ({
  Form: { template: '<form><slot :processing="false" /></form>' },
  Link: { template: '<a><slot /></a>' },
}))

import BoatShowTabContent from '../../inertia/components/boats/show/BoatShowTabContent.vue'
import BoatShow from '../../inertia/pages/boats/show.vue'
import { deferredGroupOfTab, isTabDataReady } from '../../inertia/utils/boat_show_tab_data'

const boat = { id: 13, name: 'Aventura', engines: [], sails: [], positionHistory: [] } as never

// Le squelette de page : ce que le serveur renvoie avant que les groupes de
// props différées n'arrivent (#463).
const shellProps = {
  boat,
  positionHistory: [],
  latestGpsPosition: null,
  canManageMaintenance: true,
  canManageEquipment: true,
  canManageDocuments: true,
  canManageEquipmentActions: true,
  canDeleteEquipmentActions: true,
  canEditIncidents: true,
  canDeleteIncidents: true,
  canCreateFuelLogs: true,
  canDeleteFuelLogs: true,
  canCreateNavigationLogs: true,
  canUpdateNavigationLogs: true,
  canDeleteNavigationLogs: true,
  canExport: true,
  pricing: null,
  pricingEnabled: false,
  canManagePricing: false,
} as never

const maintenanceGroup = {
  maintenanceEvents: [],
  maintenanceTasks: [],
  maintenanceSheets: [],
  boatDocuments: [],
  equipmentActions: [],
  aiSuggestions: null,
}

const navigationGroup = {
  navigationLogs: [],
  fuelLogs: [],
  incidents: [],
  portOptions: [],
  crewMemberOptions: [],
}

function tabContentProps(overrides: Record<string, unknown>) {
  return {
    ...(shellProps as unknown as Record<string, unknown>),
    isLoading: false,
    createIntent: null,
    ...overrides,
  } as never
}

describe('boats/show — onglet initial rendu côté serveur (#463)', () => {
  const originalUrl = window.location.href

  beforeEach(() => {
    window.history.replaceState({}, '', originalUrl)
  })

  afterEach(() => {
    window.history.replaceState({}, '', originalUrl)
  })

  test("ouvre directement l'onglet porté par la prop initialTab, sans lire l'URL", () => {
    // L'URL du document ne porte aucun `?tab=` : c'est le cas du rendu SSR, où
    // `window.location` n'existe pas. Sans `initialTab`, la page rendait Aperçu
    // puis basculait à l'hydratation — le flash décrit dans #463.
    window.history.replaceState({}, '', '/boats/13')

    const wrapper = mount(BoatShow, {
      props: { ...(shellProps as object), initialTab: 'history' } as never,
      shallow: true,
    })

    expect(wrapper.findComponent(BoatShowTabContent).props('tab')).toBe('history')
  })

  test('une clé de groupe en initialTab atterrit sur son premier onglet feuille', () => {
    window.history.replaceState({}, '', '/boats/13')

    const wrapper = mount(BoatShow, {
      props: { ...(shellProps as object), initialTab: 'maintenance' } as never,
      shallow: true,
    })

    expect(wrapper.findComponent(BoatShowTabContent).props('tab')).toBe('history')
  })

  test('initialTab null retombe sur Aperçu', () => {
    window.history.replaceState({}, '', '/boats/13?tab=history')

    // Le serveur fait foi : `initialTab: null` signifie « pas de ?tab= », même
    // si l'URL du navigateur en porte encore un (réécrit par un onglet précédent).
    const wrapper = mount(BoatShow, {
      props: { ...(shellProps as object), initialTab: null } as never,
      shallow: true,
    })

    expect(wrapper.findComponent(BoatShowTabContent).props('tab')).toBe('overview')
  })
})

describe('BoatShowTabContent — skeleton pendant le chargement différé (#463)', () => {
  const skeleton = '[data-testid="tab-content-skeleton"]'

  test('affiche un skeleton sur Historique tant que le groupe maintenance manque', () => {
    const wrapper = mount(BoatShowTabContent, {
      props: tabContentProps({ tab: 'history', ...navigationGroup }),
      shallow: true,
    })

    expect(wrapper.find(skeleton).exists()).toBe(true)
  })

  test('affiche un skeleton sur Journal de bord tant que le groupe navigation manque', () => {
    const wrapper = mount(BoatShowTabContent, {
      props: tabContentProps({ tab: 'navigation-logs', ...maintenanceGroup }),
      shallow: true,
    })

    expect(wrapper.find(skeleton).exists()).toBe(true)
  })

  test('rend le contenu dès que le groupe attendu est arrivé', () => {
    const wrapper = mount(BoatShowTabContent, {
      props: tabContentProps({ tab: 'history', ...maintenanceGroup, ...navigationGroup }),
      shallow: true,
    })

    expect(wrapper.find(skeleton).exists()).toBe(false)
  })

  test('un onglet sans donnée différée (Caractéristiques) ne montre aucun skeleton', () => {
    const wrapper = mount(BoatShowTabContent, {
      props: tabContentProps({ tab: 'specs' }),
      shallow: true,
    })

    expect(wrapper.find(skeleton).exists()).toBe(false)
  })

  test('un groupe partiellement arrivé compte comme non chargé', () => {
    const { crewMemberOptions, ...partialNavigation } = navigationGroup
    void crewMemberOptions

    const wrapper = mount(BoatShowTabContent, {
      props: tabContentProps({ tab: 'fuel', ...partialNavigation }),
      shallow: true,
    })

    expect(wrapper.find(skeleton).exists()).toBe(true)
  })
})

describe('boats/show — props différées qui repassent à undefined (#1287)', () => {
  const skeleton = '[data-testid="tab-content-skeleton"]'
  const missing = Object.fromEntries(Object.keys(maintenanceGroup).map((key) => [key, undefined]))

  // Seul l'onglet est simulé : la page et `BoatShowTabContent` sont réels.
  const TabStub = defineComponent({
    props: { boatDocuments: { type: Array, required: true } },
    setup: () => ({ typed: ref('') }),
    template: '<input v-model="typed" data-testid="typed" /><p>{{ boatDocuments.length }}</p>',
  })

  function mountPage(overrides: Record<string, unknown> = {}) {
    return mount(BoatShow, {
      props: { ...(shellProps as object), initialTab: 'admin-docs', ...overrides } as never,
      shallow: true,
      global: {
        stubs: { BoatShowTabContent: false, BoatShowTabAdminDocs: TabStub },
      },
    })
  }

  test("la réponse à un formulaire ne démonte pas l'onglet et garde la saisie", async () => {
    const wrapper = mountPage(maintenanceGroup)
    const input = wrapper.get('[data-testid="typed"]')
    await input.setValue('31/12/2030')

    await wrapper.setProps(missing as never)

    expect(wrapper.find(skeleton).exists()).toBe(false)
    expect(wrapper.get('[data-testid="typed"]').element).toBe(input.element)
    expect((input.element as HTMLInputElement).value).toBe('31/12/2030')
  })

  test('les données rechargées remplacent celles qui étaient gardées', async () => {
    const wrapper = mountPage({ ...maintenanceGroup, boatDocuments: [{ id: 1 }] })
    await wrapper.setProps(missing as never)
    expect(wrapper.get('p').text()).toBe('1')

    await wrapper.setProps({ ...maintenanceGroup, boatDocuments: [] } as never)
    expect(wrapper.get('p').text()).toBe('0')
  })

  test('le skeleton reste affiché au premier chargement', () => {
    const wrapper = mountPage()

    expect(wrapper.find(skeleton).exists()).toBe(true)
    expect(wrapper.find('[data-testid="typed"]').exists()).toBe(false)
  })

  test('changer de bateau ne montre jamais les données du précédent', async () => {
    const wrapper = mountPage({ ...maintenanceGroup, boatDocuments: [{ id: 1 }] })
    expect(wrapper.find('[data-testid="typed"]').exists()).toBe(true)

    await wrapper.setProps({ ...missing, boat: { ...(boat as object), id: 14 } } as never)

    expect(wrapper.find(skeleton).exists()).toBe(true)
    expect(wrapper.find('[data-testid="typed"]').exists()).toBe(false)
  })
})

describe('boat_show_tab_data', () => {
  test('chaque onglet est rattaché au groupe qui porte ses données', () => {
    expect(deferredGroupOfTab('overview')).toBe('maintenance')
    expect(deferredGroupOfTab('history')).toBe('maintenance')
    expect(deferredGroupOfTab('admin-docs')).toBe('maintenance')
    expect(deferredGroupOfTab('navigation-logs')).toBe('navigation')
    expect(deferredGroupOfTab('incidents')).toBe('navigation')
    expect(deferredGroupOfTab('specs')).toBeNull()
    expect(deferredGroupOfTab('position')).toBeNull()
  })

  test("un onglet sans groupe est prêt même si rien n'est chargé", () => {
    const nothingLoaded = { maintenance: false, navigation: false, instruments: false }

    expect(isTabDataReady('specs', nothingLoaded)).toBe(true)
    // Les photos arrivent avec la prop `boat`, non différée (#811)
    expect(isTabDataReady('photos', nothingLoaded)).toBe(true)
    expect(isTabDataReady('history', nothingLoaded)).toBe(false)
    expect(
      isTabDataReady('history', { maintenance: true, navigation: false, instruments: false })
    ).toBe(true)
  })
})

describe('boats/show — groupe différé « instruments » (#990)', () => {
  test("l'onglet Instruments attend son propre groupe, pas les deux autres", () => {
    expect(deferredGroupOfTab('instruments')).toBe('instruments')
    const others = { maintenance: true, navigation: true, instruments: false }
    expect(isTabDataReady('instruments', others)).toBe(false)
    expect(isTabDataReady('instruments', { ...others, instruments: true })).toBe(true)
    // Et les autres onglets n'attendent pas les instruments.
    expect(
      isTabDataReady('history', { maintenance: true, navigation: false, instruments: false })
    ).toBe(true)
  })

  test('skeleton tant que la prop instruments est absente', () => {
    const wrapper = mount(BoatShowTabContent, {
      props: tabContentProps({ tab: 'instruments' }),
      shallow: true,
    })
    expect(wrapper.find('[data-testid="tab-content-skeleton"]').exists()).toBe(true)
  })

  test('une fois la prop arrivée, l’onglet est monté avec le bateau et la prop', () => {
    const instruments = {
      source: null,
      latest: [],
      recent: {},
      rules: [],
      openAlerts: [],
      aisTargets: [],
      can: { manage: false, ingest: false },
    }
    const wrapper = mount(BoatShowTabContent, {
      props: tabContentProps({ tab: 'instruments', instruments }),
      shallow: true,
    })
    const tab = wrapper.findComponent({ name: 'BoatShowTabInstruments' })
    expect(tab.exists()).toBe(true)
    expect(tab.props('boatId')).toBe(13)
    expect(tab.props('instruments')).toEqual(instruments)
  })
})
