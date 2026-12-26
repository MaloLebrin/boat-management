# 2026-12-25 — E2E : toutes les pages ouvertes dans un navigateur, suite découpée en shards (#1268)

Premier lot de l'épopée #1273. Les deux smokes ouvraient les écrans d'après des listes écrites à la main : une page ajoutée n'était ouverte par aucun test, sans que rien n'échoue.

- **Toutes les pages.** `tests/browser/every_page.spec.ts` visite chaque entrée de `tests/browser/pages_registry.ts` (visiteur, admin, mécanicien, propriétaire, admin plateforme) et vérifie le composant rendu, le statut HTTP, le montage de Vue, l'absence d'erreur JavaScript et d'écart d'hydratation. Il remplace `smoke_public.spec.ts` et `smoke_authenticated.spec.ts`, dont il reprend toutes les adresses.
- **Garde d'hygiène.** `tests/unit/hygiene/e2e_pages.spec.ts` échoue en nommant toute page de `inertia/pages/` absente du registre. Les pages qu'une visite n'atteint pas (défi 2FA, 419, 429, 500, maintenance) y sont exclues avec leur raison.
- **CI.** `test-e2e` tourne en 4 shards générés par `scripts/ci_test_shards.mjs --e2e` ; un job d'agrégation garde le nom `test-e2e`. Un spec peut déclarer son poids (`// shard-weight: 40`).
- **Règle.** `docs/dev/testing.md` élargit la règle de #700 : la suite navigateur porte aussi un à trois parcours clés par feature. Droits, validations et limites de plan restent en fonctionnel.
- **Défaut constaté.** `/en/install-signal-k-on-board` porte deux `id="app"` : le lien `#app` vise la racine de la page au lieu de la section « installer l'application ».
