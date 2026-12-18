# 2026-12-18 — Impersonation : écrans refusés comparés par route (#1141)

- **Faille corrigée avant merge** : les lectures refusées pendant une impersonation étaient comparées à l'URL par des motifs ancrés (`$`). Le routeur AdonisJS sert aussi `/settings/me/export/` (slash final) : l'admin pouvait télécharger l'export RGPD complet du compte, ou le CSV d'historique, en ajoutant un `/`.
- La liste devient `IMPERSONATION_RESTRICTED_ROUTES` (`shared/constants/impersonation.ts`), **par nom de route** ; `ImpersonationMiddleware` compare `ctx.route.name`, la route réellement résolue, quelle que soit l'écriture de l'URL.
- Le refus renvoie à `/dashboard` sans recopier la query string de la requête refusée.
- Tests : variantes avec slash final en `GET` et en `HEAD`, et avec query string (`tests/functional/admin/impersonation_secrets.spec.ts`) ; la garde `tests/unit/hygiene/impersonation_restricted_routes.spec.ts` vérifie que la constante et sa liste motivée nomment les mêmes routes, toutes présentes dans la table de routage.
