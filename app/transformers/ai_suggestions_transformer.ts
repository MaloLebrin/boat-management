import type AiAnalysis from '#models/ai_analysis'
import type { AiSuggestion, AiSuggestionsPanelData } from '#shared/types/ai'

/** Dernière analyse → panneau IA. Une ligne illisible vaut « aucune analyse ». */
export function toAiSuggestionsPanel(
  latest: Pick<AiAnalysis, 'responseText'> | null
): AiSuggestionsPanelData {
  if (!latest) return { analyzed: false, suggestions: [] }
  try {
    return { analyzed: true, suggestions: JSON.parse(latest.responseText) as AiSuggestion[] }
  } catch {
    return { analyzed: false, suggestions: [] }
  }
}
