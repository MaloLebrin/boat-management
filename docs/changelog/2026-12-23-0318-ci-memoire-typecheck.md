# 2026-12-23 — CI : le job `typecheck` ne manque plus de mémoire

Le job `typecheck` échouait en « JavaScript heap out of memory », sur `main` comme sur les PR, sans aucune erreur de type.

- **Cause.** `vue-tsc` demande entre 2,2 et 2,4 Go, et Node se limite par défaut à 2 Go sur le runner.
- **Correctif.** `.github/workflows/ci.yml` : le job porte la limite à 4 Go (`NODE_OPTIONS=--max-old-space-size=4096`).
