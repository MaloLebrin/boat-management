# 2026-12-22 — Tests fonctionnels : le bundle SSR est compilé avant le premier test

Le job `test-backend (functional-3)` échouait par intermittence sur `main` et sur les PR (`Error: Test timeout` sur `signup_throttle`, puis sur `module_gating`). Ce n'était pas toujours le même test : c'était à chaque fois le premier test du shard qui rendait une page Inertia.

- **Cause.** Au premier rendu, le dev server Vite transforme `inertia/ssr.ts` et toutes les pages, que le glob charge en `eager`. Sur un runner de CI, ce premier rendu prend déjà ~27 s sur un run vert, pour un délai de 30 s par test fonctionnel (`adonisrc.ts`). Il suffisait d'un runner un peu plus lent pour que le test échoue.
- **Correctif.** `tests/bootstrap.ts` : `warmInertiaSsr()`, lancé en `suite.setup` des suites HTTP juste après le démarrage du serveur, importe une fois l'entrypoint SSR par un module runner Vite. Il ne fait rien sans dev server (build de production). Le coût est payé dans un hook de suite, qui n'a pas de délai, et les rendus suivants réutilisent les transformations du dev server. Le délai des tests n'est pas relevé.
- **Mesure.** En local, le premier test rendu de `module_gating.spec.ts` passe de 16 s à 5 s.
