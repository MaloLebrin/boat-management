# 2026-12-08 — Couverture de tests mesurée en CI, avec seuils plancher (#860)

L'outillage de couverture existait (`pnpm test:coverage` avec c8, `pnpm test:inertia:coverage`
avec Vitest) mais ne tournait jamais en CI et n'avait aucun seuil : la couverture pouvait
reculer sans bruit. Elle est désormais mesurée à chaque CI, et un recul la fait échouer.

- **Backend.** Les shards `test-backend-*` tournent avec `NODE_V8_COVERAGE` et publient leur
  dump V8 brut en artefact (1 jour). Un nouveau job `coverage-backend` les fusionne
  (`c8 report`) et applique `scripts/check_backend_coverage.mjs` : seuil global et seuils par
  dossier (`app/services`, `app/policies`), sur les quatre métriques. Un dossier listé qui ne
  mesure plus aucun fichier fait échouer le contrôle. Le check requis `test-backend` attend
  désormais `coverage-backend`.
- **Frontend.** Vitest est shardé depuis #1071 : chaque shard tourne avec
  `--reporter=blob --coverage` et publie son rapport ; le job d'agrégation `test-frontend`
  fusionne (`vitest --merge-reports --coverage`) et applique les seuils (global et
  `inertia/composables/**`, dans `coverage.thresholds` de `vitest.config.ts`). Sous `--shard`, la
  config coupe les seuils : un shard ne voit qu'un tiers des tests. Les mocks de
  `tests/inertia/__mocks__` sortent du calcul.
- **Seuils posés juste sous la mesure de `main`** (après #1070) : backend lignes 93,3 % → seuil
  92 %, `app/services` 93,0 % → 92 %, `app/policies` 100 % → 98 % ; frontend lignes 70,2 % →
  69 %, `inertia/composables` 89,7 % → 88 %. Règle : on les monte avec la couverture, on ne les
  baisse pas.
- **Rapports.** Tableau mesuré/seuil dans le résumé de chaque job, rapport HTML en artefact
  (`coverage-backend-html`, `coverage-frontend-html`, 14 jours).
- **En local.** `pnpm test:coverage` applique aussi les seuils backend après le run c8.
- **Tests.** `tests/unit/hygiene/backend_coverage_thresholds.spec.ts` : agrégation par dossier
  (préfixe exact), échec nommé, dossier vide refusé, arrondi par défaut.
- **Doc.** `docs/dev/testing.md`, section « Couverture et seuils plancher (#860) ».
- **Mesure de référence backend : la CI.** Le job `coverage-backend` (shards fusionnés, Node 24)
  compte environ 1 point de fonctions de moins qu'un run local non shardé (90,2 % contre
  91,1 %) : les seuils de fonctions sont posés sous la mesure de la CI (global 89 %,
  `app/services` 92 %).
- **Dumps préfixés par shard** avant l'envoi en artefact : deux runners peuvent produire le même
  nom de fichier (`coverage-<pid>-<horodatage>-<n>.json`), que la fusion aurait écrasé.
