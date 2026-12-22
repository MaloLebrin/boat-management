# 2026-12-22 — Montants d'un plein dans la devise de l'organisation (assistant IA)

Suite de #1227 et #1239. Quand l'assistant propose d'enregistrer un plein, le résumé à confirmer affichait « EUR » en dur après le prix au litre et le coût total.

- **Correctif.** `AssistantActionSummary.vue` passe par `useNumberFormat()` : les deux montants suivent la devise de travail de l'organisation et le format de la langue de l'app. Le prix au litre garde quatre décimales, comme dans l'onglet carburant (clé `fuel_logs.perLiter`).
- **Inchangé.** Ce que l'assistant propose et ce qui est enregistré à la confirmation : seul l'affichage change.
- **Tests.** `tests/inertia/assistant_action_summary.spec.ts` : organisations en CHF, en GBP et sans devise réglée, montants absents.
