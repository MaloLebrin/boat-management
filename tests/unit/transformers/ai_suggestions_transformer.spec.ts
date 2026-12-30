import { test } from '@japa/runner'
import { toAiSuggestionsPanel } from '#transformers/ai_suggestions_transformer'

test.group('toAiSuggestionsPanel (#1345)', () => {
  test('sépare « aucune analyse » de « rien à signaler »', ({ assert }) => {
    assert.deepEqual(toAiSuggestionsPanel(null), { analyzed: false, suggestions: [] })
    assert.deepEqual(toAiSuggestionsPanel({ responseText: '[]' }), {
      analyzed: true,
      suggestions: [],
    })
    assert.deepEqual(toAiSuggestionsPanel({ responseText: '[{"text":"Vidange"}]' }), {
      analyzed: true,
      suggestions: [{ text: 'Vidange' }],
    })
  })

  test('une ligne illisible vaut « aucune analyse »', ({ assert }) => {
    assert.deepEqual(toAiSuggestionsPanel({ responseText: '{' }), {
      analyzed: false,
      suggestions: [],
    })
  })
})
