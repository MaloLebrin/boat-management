# 2026-12-26 — États des lieux : chaque libellé vise le champ de son panneau (#1280)

Sur l'état des lieux d'une réservation, cliquer « Niveau de carburant » dans le panneau de retour donnait le focus au champ du départ.

- **Cause.** `InspectionForm.vue` posait des `id` fixes (`performedAt`, `fuelLevel`, `engineHours`) et la page le monte deux fois, pour le départ et pour le retour. Un `<label for>` vise le premier élément qui porte l'id : toujours celui du départ. Les ids des libellés et des messages d'erreur, qui en dérivent, étaient en double eux aussi.
- **Correctif.** Le formulaire ne donne plus d'`id` : `BaseField` en génère un par champ avec `useId()` (#1279), identique entre le rendu serveur et l'hydratation. Les `name`, donc les données envoyées, ne changent pas.
- **Tests.** `tests/inertia/inspection_form_unique_ids.spec.ts` monte la page avec ses deux panneaux : ids uniques, libellés, noms des champs, messages d'erreur, rendu serveur puis hydratation. `tests/browser/reservation_inspection.spec.ts` clique chaque libellé des deux panneaux dans un vrai navigateur.
- **Docs.** `docs/frontend/ui-map.md` (section « Champs de formulaire — libellé relié au contrôle »).
