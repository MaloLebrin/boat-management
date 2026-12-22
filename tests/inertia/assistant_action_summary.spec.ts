import { afterEach, describe, expect, test, vi } from 'vitest'
import AssistantActionSummary from '../../inertia/components/assistant/AssistantActionSummary.vue'
import type { AssistantFuelLogAction } from '../../shared/types/assistant'
import { mountWithStubs, resetInertiaMock } from './helpers/mount'

vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

const APP_T = {
  'assistant.proposal.pricePerLiter': 'Prix/litre :',
  'assistant.proposal.totalCost': 'Coût total :',
  'fuel_logs.perLiter': '{price}/L',
}

function fuelText(
  costs: { pricePerLiter: number | null; totalCost: number | null },
  organizationCurrency?: string,
  locale = 'fr'
): string {
  const action: AssistantFuelLogAction = {
    kind: 'log_fuel',
    boatId: 1,
    boatName: 'Mistral II',
    fueledAt: '2026-06-24T08:00:00.000Z',
    quantityLiters: 120,
    boatEngineId: null,
    engineLabel: null,
    fuelType: null,
    supplier: null,
    notes: null,
    ...costs,
  }
  const wrapper = mountWithStubs(AssistantActionSummary, {
    props: { action },
    locale,
    pageProps: { appT: APP_T, organizationCurrency },
  })
  // `Intl` pose des espaces insécables entre le montant et la devise.
  return wrapper.text().replace(/\s/g, ' ')
}

afterEach(() => resetInertiaMock())

describe('AssistantActionSummary — montants d’un plein', () => {
  test("suivent la devise et la langue de l'organisation, jamais « EUR » en dur", () => {
    const costs = { pricePerLiter: 1.8945, totalCost: 1227.34 }

    const fr = fuelText(costs, 'CHF')
    expect(fr).toContain('1,8945 CHF/L')
    expect(fr).toMatch(/1 227,34 CHF/)
    expect(fr).not.toMatch(/EUR|€/)

    const en = fuelText(costs, 'GBP', 'en')
    expect(en).toContain('£1.8945/L')
    expect(en).toContain('£1,227.34')
  })

  test('restent en euros pour une organisation sans devise réglée', () => {
    const text = fuelText({ pricePerLiter: 1.9, totalCost: 80 })
    expect(text).toContain('1,9000 €/L')
    expect(text).toContain('80,00 €')
  })

  test('sont masqués quand ils ne sont pas renseignés', () => {
    const text = fuelText({ pricePerLiter: null, totalCost: null }, 'CHF')
    expect(text).not.toContain('Prix/litre')
    expect(text).not.toContain('Coût total')
  })
})
