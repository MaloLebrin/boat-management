import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import type { AiSuggestionsPanelData } from '../../shared/types/ai'
import BoatOverviewAiPanel from '../../inertia/components/boats/show/tabs/overview/BoatOverviewAiPanel.vue'

vi.mock('@inertiajs/vue3', () => ({
  router: { post: vi.fn() },
  usePage: () => ({
    props: {
      appT: {
        'boats.show.overview.aiEmpty': "Cliquez sur 'Actualiser' pour des suggestions IA.",
        'boats.show.overview.aiNothingToReport': 'Dernière analyse : rien à signaler.',
        'boats.show.overview.aiTitle': 'Assistant IA',
        'boats.show.overview.aiRefresh': 'Actualiser',
        'boats.show.overview.aiRefreshing': 'Analyse en cours…',
      },
      locale: 'fr',
      currentPlan: 'pro',
    },
  }),
}))

function panelText(aiSuggestions: AiSuggestionsPanelData | null): string {
  const wrapper = mount(BoatOverviewAiPanel, {
    props: { boatId: 1, aiSuggestions },
    global: { stubs: { UpgradePlanModal: true } },
  })
  return wrapper.text().replace(/\s+/g, ' ')
}

describe('BoatOverviewAiPanel', () => {
  test("affiche l'état vide quand aucune analyse n'existe (null)", () => {
    expect(panelText(null)).toContain("Cliquez sur 'Actualiser'")
  })

  test("affiche l'état vide sans analyse — forme envoyée par le backend (#478)", () => {
    expect(panelText({ analyzed: false, suggestions: [] })).toContain("Cliquez sur 'Actualiser'")
  })

  test('une analyse vide se dit, sans inviter à en lancer une (#1345)', () => {
    const text = panelText({ analyzed: true, suggestions: [] })

    expect(text).toContain('Dernière analyse : rien à signaler.')
    expect(text).not.toContain("Cliquez sur 'Actualiser'")
  })

  test('affiche les suggestions quand la liste est remplie', () => {
    const text = panelText({
      analyzed: true,
      suggestions: [{ text: 'Vérifier l’anode du moteur' }],
    })

    expect(text).toContain('Vérifier l’anode du moteur')
    expect(text).not.toContain("Cliquez sur 'Actualiser'")
  })
})
