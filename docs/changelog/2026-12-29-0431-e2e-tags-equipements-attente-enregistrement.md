# 2026-12-29 — E2E : tags des équipements, attente de l'enregistrement

Le shard `test-e2e (e2e-1)` échouait par intermittence sur `main`, dans `tests/browser/equipment_tags.spec.ts`.

- **Cause.** Après l'envoi du formulaire de la voile, le test attendait une URL contenant `/boats/:id`. L'URL d'édition (`/boats/:id/sails/:sailId/edit`) la contient déjà : l'attente se terminait aussitôt et la navigation suivante pouvait couper l'enregistrement. Le tag « Hivernage » n'apparaissait alors jamais.
- **Correctif.** Le test attend le chemin exact de la redirection, `/boats/:id`. Aucun changement dans l'application.
