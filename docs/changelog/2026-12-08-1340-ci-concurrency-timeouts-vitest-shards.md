# 2026-12-08 — CI : annulation des runs obsolètes, délais par job, Vitest shardé et build Docker sur PR (#1071)

Constat A-14 de l'audit d'architecture du 2026-11-28 : une nouvelle poussée laissait tourner
l'ancien pipeline jusqu'au bout, un job bloqué pouvait consommer 6 h, Vitest tournait dans un
seul job et un Dockerfile cassé ne se voyait qu'après le merge.

- **Annulation.** `ci.yml` déclare `concurrency: { group: ci-${{ github.ref }} }`, avec
  `cancel-in-progress` sur toute ref **sauf `main`** : l'image GHCR est publiée par
  `docker.yml` après un CI vert de `main`, un run annulé n'en produirait aucune. Sur `main`,
  le groupe porte le SHA : un groupe commun aurait annulé les runs en attente.
  Les jobs d'agrégation passent de `always()` à `!cancelled()`.
- **Délais.** Chaque job de `ci.yml` et `docker.yml` porte un `timeout-minutes`
  (≈ 3× la durée observée, de 5 à 30 min).
- **Vitest shardé.** `test-frontend-shards` lance `pnpm test:inertia --shard=i/3` sur
  3 jobs ; le job d'agrégation `test-frontend` garde le nom du check d'avant. Une couverture
  globale demandera une fusion des rapports (`--reporter=blob` puis `--merge-reports`).
- **Build Docker sur PR.** `docker.yml` a un job `build-check` (build sans login ni push),
  déclenché sur les PR qui touchent `Dockerfile`, `.dockerignore`, `package.json`, `pnpm-lock.yaml`,
  `pnpm-workspace.yaml`, `patches/**`, `docker/**` ou le workflow lui-même. Il relit le
  cache GHA de `main` sans y écrire. La publication reste réservée à `workflow_run` sur `main`,
  dans l'ordre (`:latest` ne recule pas) ; si plusieurs merges s'enchaînent pendant un build,
  seul le plus récent est publié.
- **Docs.** `docs/dev/testing.md` (section « CI — Vitest shardé, annulation et délais ») et
  `docs/dev/hosting.md` (§ 1, l'image).
- **Hors périmètre.** Le cache de `node_modules` entre jobs, cité par l'audit, n'est pas traité
  ici.
