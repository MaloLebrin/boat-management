import type { Component } from 'vue'
import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import { makeSpotRow } from './helpers/spot_row'

/**
 * Libellés de montant dans la devise de l'organisation (#1239) : montés avec les
 * vraies traductions, dans les deux langues, pour une organisation en CHF.
 */
vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  const { ref } = await import('vue')
  return { ...inertiaMock(), useRemember: (initial: unknown) => ref(initial) }
})

vi.mock('@adonisjs/inertia/vue', () => ({
  Form: { template: '<form><slot :processing="false" :errors="{}" /></form>' },
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

import BudgetEntryForm from '../../inertia/components/boats/budget/BudgetEntryForm.vue'
import BudgetEntryList from '../../inertia/components/boats/budget/BudgetEntryList.vue'
import BudgetPortStayForm from '../../inertia/components/boats/budget/BudgetPortStayForm.vue'
import BudgetPortStayList from '../../inertia/components/boats/budget/BudgetPortStayList.vue'
import BoatGenericEquipmentFields from '../../inertia/components/boats/equipment/BoatGenericEquipmentFields.vue'
import GenericShowTabInfo from '../../inertia/components/boats/equipment/show/tabs/GenericShowTabInfo.vue'
import BoatTaskActions from '../../inertia/components/boats/maintenance/BoatTaskActions.vue'
import MaintenanceWorkOrderFields from '../../inertia/components/boats/maintenance/MaintenanceWorkOrderFields.vue'
import BoatSafetyEquipmentFields from '../../inertia/components/boats/safety/BoatSafetyEquipmentFields.vue'
import SafetyShowTabInfo from '../../inertia/components/boats/safety/show/tabs/SafetyShowTabInfo.vue'
import BoatEquipmentSailFields from '../../inertia/components/boats/sail/BoatEquipmentSailFields.vue'
import BoatFuelLogForm from '../../inertia/components/boats/show/tabs/BoatFuelLogForm.vue'
import NavigationActiveCard from '../../inertia/components/boats/show/tabs/NavigationActiveCard.vue'
import EnginePartModal from '../../inertia/components/engines/show/EnginePartModal.vue'
import MarinaStayFormModal from '../../inertia/components/ports/modals/MarinaStayFormModal.vue'
import MooringContractFormModal from '../../inertia/components/ports/modals/MooringContractFormModal.vue'
import SpotFormModal from '../../inertia/components/ports/modals/SpotFormModal.vue'
import ReportBoatTable from '../../inertia/components/reports/ReportBoatTable.vue'

const DOMAINS = ['boats', 'budget', 'equipment', 'fuel_logs', 'ports', 'reports'] as const
const LANG_FILES = import.meta.glob<Record<string, unknown>>('../../resources/lang/*/*.json', {
  eager: true,
  import: 'default',
})

function flatten(node: unknown, prefix: string): [string, string][] {
  if (typeof node === 'string') return [[prefix, node]]
  return Object.entries(node as object).flatMap(([key, value]) =>
    flatten(value, `${prefix}.${key}`)
  )
}

function translations(locale: string): Record<string, string> {
  return Object.fromEntries(
    DOMAINS.flatMap((domain) =>
      flatten(LANG_FILES[`../../resources/lang/${locale}/${domain}.json`], domain)
    )
  )
}

const TRANSLATIONS = { fr: translations('fr'), en: translations('en') }

const boat = { id: 7, engines: [] }
const item = { purchasePrice: 120, purchasedAt: null, expiryDate: null, notes: null }
const harbour = { open: true, portId: 3, spots: [], boats: [], clients: [] }
const totals = {
  costs: { total: 100 },
  rentalRevenue: 0,
  invoicedPaid: 0,
  margin: 0,
  occupancyRate: 0,
  engineHours: 4,
  costPerEngineHour: 25,
  costPerRentalDay: 10,
}

interface Screen {
  name: string
  component: Component
  props: Record<string, unknown>
  /** Bouton à cliquer pour faire apparaître le champ. */
  open?: string
  fr: string[]
  en: string[]
}

const PURCHASE_PRICE = { fr: ["Prix d'achat (CHF)"], en: ['Purchase price (CHF)'] }

const SCREENS: Screen[] = [
  {
    name: 'BudgetEntryForm',
    component: BudgetEntryForm,
    props: { boatId: 7 },
    fr: ['Montant (CHF)'],
    en: ['Amount (CHF)'],
  },
  {
    name: 'BudgetEntryList',
    component: BudgetEntryList,
    props: {
      boatId: 7,
      canManage: true,
      entries: [{ id: 1, label: 'Divers', amount: 10, date: '2026-06-01', category: 'other' }],
    },
    open: 'common.edit',
    fr: ['Montant (CHF)'],
    en: ['Amount (CHF)'],
  },
  {
    name: 'BudgetPortStayForm',
    component: BudgetPortStayForm,
    props: { boatId: 7 },
    fr: ['Coût (CHF)'],
    en: ['Cost (CHF)'],
  },
  {
    name: 'BudgetPortStayList',
    component: BudgetPortStayList,
    props: {
      boatId: 7,
      canManage: true,
      stays: [{ id: 1, portName: 'Brest', startedAt: '2026-06-01', endedAt: null, cost: 10 }],
    },
    open: 'common.edit',
    fr: ['Coût (CHF)'],
    en: ['Cost (CHF)'],
  },
  {
    name: 'BoatGenericEquipmentFields',
    component: BoatGenericEquipmentFields,
    props: { errors: {} },
    ...PURCHASE_PRICE,
  },
  { name: 'GenericShowTabInfo', component: GenericShowTabInfo, props: { item }, ...PURCHASE_PRICE },
  {
    name: 'BoatSafetyEquipmentFields',
    component: BoatSafetyEquipmentFields,
    props: { errors: {} },
    ...PURCHASE_PRICE,
  },
  { name: 'SafetyShowTabInfo', component: SafetyShowTabInfo, props: { item }, ...PURCHASE_PRICE },
  {
    name: 'BoatEquipmentSailFields',
    component: BoatEquipmentSailFields,
    props: { errors: {} },
    ...PURCHASE_PRICE,
  },
  {
    name: 'EnginePartModal',
    component: EnginePartModal,
    props: { open: true, boatId: 7, engineId: 5, editingPart: null },
    ...PURCHASE_PRICE,
  },
  {
    name: 'MaintenanceWorkOrderFields',
    component: MaintenanceWorkOrderFields,
    props: { idPrefix: 'task' },
    fr: ['Coût prévu (CHF)'],
    en: ['Estimated cost (CHF)'],
  },
  {
    name: 'BoatTaskActions (aria-label)',
    component: BoatTaskActions,
    props: { boatId: 7, task: { id: 1, title: 'Vidange', status: 'open', estimatedCost: 80 } },
    fr: ['aria-label="Coût réel (CHF)"'],
    en: ['aria-label="Actual cost (CHF)"'],
  },
  {
    name: 'BoatFuelLogForm',
    component: BoatFuelLogForm,
    props: { boat },
    fr: ['Prix/L (CHF, optionnel)', 'Coût total (CHF, optionnel)'],
    en: ['Price/L (CHF, optional)', 'Total cost (CHF, optional)'],
  },
  {
    name: 'NavigationActiveCard',
    component: NavigationActiveCard,
    props: {
      boat,
      log: {
        id: 5,
        departedAt: '2026-06-24T08:00:00.000Z',
        entriesCount: 0,
        windForceBeaufort: null,
        crewCount: null,
        engineHoursStart: null,
      },
      portOptions: [],
      canUpdate: true,
      canCreateFuelLogs: true,
    },
    open: 'navigation_logs.active.fuelBtn',
    fr: ['Prix/L (CHF, optionnel)'],
    en: ['Price/L (CHF, optional)'],
  },
  {
    name: 'SpotFormModal',
    component: SpotFormModal,
    props: { open: true, portId: 3, pontoonId: 1, spot: makeSpotRow() },
    fr: ['Tarif nuitée (CHF)', 'Tarif mensuel (CHF)', 'Tarif annuel (CHF)'],
    en: ['Nightly rate (CHF)', 'Monthly rate (CHF)', 'Annual rate (CHF)'],
  },
  {
    name: 'MarinaStayFormModal',
    component: MarinaStayFormModal,
    props: harbour,
    open: 'ports.harbour.stays.form.addService',
    fr: ['Tarif nuitée (CHF)', 'Prix unitaire (CHF)'],
    en: ['Nightly rate (CHF)', 'Unit price (CHF)'],
  },
  {
    name: 'MooringContractFormModal',
    component: MooringContractFormModal,
    props: harbour,
    fr: ['Montant par échéance (CHF HT)'],
    en: ['Amount per period (CHF excl. VAT)'],
  },
  {
    name: 'ReportBoatTable',
    component: ReportBoatTable,
    props: {
      rows: [{ ...totals, boatId: 7, boatName: 'Belle Île' }],
      totals,
      charterEnabled: true,
      invoicingEnabled: false,
    },
    fr: ['CHF / h moteur', 'CHF / jour loué'],
    en: ['CHF / engine h', 'CHF / rental day'],
  },
]

describe.each(['fr', 'en'] as const)(
  'amount labels in the organization currency — %s',
  (locale) => {
    const appT = TRANSLATIONS[locale]

    test.each(SCREENS)('$name', async ({ component, props, open, ...expected }) => {
      const wrapper = mountWithStubs(component, {
        props,
        locale,
        pageProps: { appT, organizationCurrency: 'CHF' },
      })
      if (open) {
        const label = appT[open] ?? open
        const button = wrapper
          .findAll('button')
          .find((b) => b.text().includes(label) || b.attributes('aria-label') === label)
        expect(button, `bouton « ${label} »`).toBeDefined()
        await button!.trigger('click')
      }

      const html = wrapper.html()
      for (const label of expected[locale]) expect(html).toContain(label)
      expect(html).not.toMatch(/€|\bEUR\b|\{currency\}/)
    })

    test('no label of these domains hardcodes the euro', () => {
      const hardcoded = Object.entries(appT).filter(([, text]) => /€|\bEUR\b/.test(text))
      expect(hardcoded).toEqual([])
    })
  }
)
