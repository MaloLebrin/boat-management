# 2026-12-30 — Tests : specs IA alignées sur le jour de Paris (#1352)

Deux tests d'intégration échouaient en fin de soirée UTC (23 h-minuit l'hiver, 22 h-minuit l'été), quand Paris est déjà au lendemain. Aucun changement de comportement de l'app : seuls des tests sont modifiés.

- **Cause.** Les services IA datent leurs prompts au jour de Paris (`parisDay()`) ; les tests calculaient leur jour de référence en UTC, avec `DateTime.now()`.
- **Correctif.** `ai_analysis_service.spec.ts` et `ai_proactive_suggestion_service.spec.ts` partent de `parisDay()`. Dans le second, l'avance de l'horloge se fait à heure de Paris constante : un changement d'heure entre deux étapes ne décale plus le jour.
- **Même erreur ailleurs.** `ai_fleet_context_service.spec.ts` prenait aussi le jour UTC. Il n'échouait pas, mais vérifiait l'absence de la mauvaise date dans l'input : aligné.
- **Tests.** Suites `unit` et `integration` complètes et specs IA fonctionnelles, horloge figée à 12:00 UTC et à 23:30 UTC.
