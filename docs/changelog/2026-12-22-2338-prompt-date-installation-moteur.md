# 2026-12-22 — Suggestions IA : la date d'un moteur est sa date d'installation (#1251)

Le prompt des suggestions moteur présentait la date d'installation comme une date de fabrication. Le modèle pouvait donc se tromper sur l'âge d'un moteur d'occasion remonté récemment.

- **Cause.** `manufacturedAt` désigne l'installation à bord pour un moteur (#1247), mais le prompt écrivait « fabriqué le » et « manufactured ».
- **Correctif.** `engine_suggestions_prompt.ts` écrit « installé le » en français et « installed on » en anglais. Les autres prompts ne citent pas cette date.
- **Tests.** `tests/unit/ai/prompts/engine_suggestions_prompt.spec.ts`, dans les deux langues.
