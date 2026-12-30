# 2026-12-30 — Suggestions IA : sortie JSON fiable, relance corrective, plus de résultat vide enregistré (#1344)

Les suggestions IA (analyse de flotte, bateau, moteur) n'avaient aucune défense contre une réponse mal formée du modèle : le panneau restait vide sans explication, parfois pendant des semaines.

- **Cause.** `parseSuggestionsResponse` rendait une liste vide sur une sortie illisible, et `AiAnalysisService` l'enregistrait comme une analyse aboutie, avec son `context_hash`. Le job planifié tenait alors le scope pour traité tant que son contexte ne changeait pas, et une notification `ai.suggestions_ready` partait pour un résultat vide. L'appel Mistral ne fixait ni température ni format de sortie, et rien ne relançait une réponse invalide.
- **Appel.** `AiGatewayCallOptions` gagne `temperature` et `jsonOutput`, transmis par l'adaptateur Mistral (`temperature`, `responseFormat: json_object`). Les suggestions partent en température `AI_SUGGESTIONS_TEMPERATURE` (0,2) et en sortie JSON. Les autres adaptateurs ignorent ces options : aucune feature ouverte au BYOK ne les demande.
- **Contrat de sortie.** Le prompt demande un objet `{"suggestions":[{"text":"…"}]}` — le JSON mode de Mistral rend un objet, pas un tableau. Le parseur accepte encore un tableau nu. Le format stocké dans `ai_analyses.response_text` ne change pas (tableau de `{text}`) : aucun changement côté interface.
- **Relance corrective.** Une sortie sans aucune suggestion exploitable est relancée une fois, la réponse fautive dans le fil, sous la même réservation de quota. Les tokens des deux appels sont émargés.
- **Échec.** Si la relance échoue aussi, `AiInvalidResponseError` est levée et **rien n'est enregistré**. Refresh manuel : flash `flash.ai.analysisError`. Job planifié : erreur journalisée, scope ni compté ni notifié, retenté au run suivant.
- **Suggestion vide.** Une entrée dont le `text` est vide après rognage est écartée.
- **Migration.** `1919000000000_purge_empty_ai_suggestions` supprime les analyses de suggestions déjà enregistrées vides (`response_text = '[]'`), pour que le job régénère ces scopes.
- **Tests.** `tests/unit/ai/prompts/suggestions_prompt.spec.ts`, `tests/unit/services/ai_provider_adapters.spec.ts`, `tests/integration/services/ai_analysis_service.spec.ts`, `tests/integration/services/ai_proactive_suggestion_service.spec.ts`.
