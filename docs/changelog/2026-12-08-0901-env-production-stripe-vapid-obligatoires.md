# 2026-12-08 — Production : démarrage refusé sans Stripe ni VAPID, `QUEUE_DRIVER=redis` retiré (#1072)

Audit d'architecture du 2026-11-28, constat A-15. `start/env.ts` déclarait toutes
les clés Stripe et VAPID en `optional()`, y compris en production : une clé
manquante ne se voyait qu'au premier paiement ou au premier envoi push.

- **Contrôle de production.** Nouveau module pur `start/env_production.ts`, appelé
  par `start/env.ts` juste après la validation du schéma. Quand
  `NODE_ENV=production`, le démarrage échoue si `STRIPE_SECRET_KEY`,
  `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET`, `VAPID_PUBLIC_KEY` ou
  `VAPID_PRIVATE_KEY` est absente ou vide, si `SESSION_DRIVER=memory` ou si
  `QUEUE_DRIVER=sync` (chaque job s'exécuterait dans la requête, les workers ne
  recevraient rien). Le message liste toutes les variables en cause d'un coup.
- **Dev, test et CI inchangés.** Hors production le contrôle ne fait rien : les
  clés restent optionnelles, `SESSION_DRIVER=memory` et `QUEUE_DRIVER=sync`
  restent acceptés (tests).
  Les commandes Ace qui ne démarrent pas l'application (`node ace build` du
  Dockerfile) ne chargent pas l'environnement et ne sont pas concernées. Le
  `migrator` du `docker-compose.prod.yml` lit le même `.env` : un déploiement
  incomplet échoue dès la migration.
- **Non exigés.** `VAPID_SUBJECT` (repli sur `MAIL_FROM_ADDRESS`) et les
  identifiants de prix `STRIPE_*_PRICE_ID`.
- **`QUEUE_DRIVER`.** `redis` est retiré de l'enum : aucun adaptateur Redis n'est
  branché dans `config/queue.ts`. Valeurs acceptées : `sync`, `database`.
- **`/up`.** L'avertissement « Web Push désactivé » journalisé par
  `HealthService` en production est retiré : le démarrage échoue désormais
  avant. `checks.vapid: missing` reste visible en local et en test.
- **Déploiement.** Vérifier que `STRIPE_CONNECT_WEBHOOK_SECRET` est dans le
  `.env` de production avant de déployer : sans lui, le `migrator` échoue.
- **Docs.** `.env.example` et `docs/dev/hosting.md` (tableau des variables de
  production et section « Contrôle propre à la production »).
- **Tests.** `tests/unit/config/env_production.spec.ts` : dev/test sans clés,
  configuration complète, chaque clé manquante, valeur vide, driver de session `memory`, driver de queue `sync`,
  message d'erreur complet, branchement dans `start/env.ts`, absence de `redis`.
