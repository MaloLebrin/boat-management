# 2026-12-23 — Mise en production depuis un dépôt privé

Le dépôt GitHub est passé en privé : `scripts/deploy.sh` téléchargeait les
fichiers de la stack depuis `raw.githubusercontent.com` sans authentification,
GitHub répondait 404 et la mise en production de `v0.3.1` s'est arrêtée là, sans
toucher à la version en service.

- Les fichiers viennent maintenant de l'API GitHub, avec un token en lecture
  seule lu dans `/opt/stacks/fleetai/.github_token` (root, mode 0600).
- Le token ne passe ni par la ligne de commande de `curl` ni par les logs.
- Sans ce fichier, le téléchargement reste anonyme : rien à faire si le dépôt
  redevient public.
- Un fichier vide ou mal formé arrête le script avant tout appel réseau, et un
  téléchargement en échec indique où regarder.

**À faire sur le VPS** : créer le token et recopier `deploy.sh`, qui ne se met
pas à jour tout seul — `docs/dev/runbook.md`, § 7, étapes 2 et 2 quater.
