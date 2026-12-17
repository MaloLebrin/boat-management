# 2026-12-17 — Back-office plateforme : écran Utilisateurs (#1124)

Troisième lot de l'espace d'administration plateforme (série ouverte par #1121). Retrouver un compte à partir d'une adresse e-mail et voir à quelles organisations il appartient.

- **Routes** (groupe `/admin`, derrière `middleware.platformAdmin()` : **404** pour tout autre visiteur, anonyme et admin d'organisation compris) :
  - `GET /admin/users` (`admin.users.index`) : liste paginée (25 par page, les plus récents d'abord). Recherche `q` sur l'e-mail et le nom, insensible à la casse, avec `%`/`_` échappés. Filtres `twoFactor`, `sso` et `platformAdmin` (`yes`/`no`) et `anonymized` (absent : comptes anonymisés exclus ; `include` : inclus ; `only` : seuls). Une valeur inconnue est ignorée, la page est bornée.
  - `GET /admin/users/:id` (`admin.users.show`, `id` numérique) : fiche en lecture seule. Un compte absent, ou le compte démo, renvoie vers la liste avec le flash `flash.admin.userNotFound`. Un compte anonymisé reste consultable.
- **Liste** : nom, e-mail, organisations (liées à leur fiche, démo exclue), dernière connexion, date de création, pastilles 2FA, SSO, admin plateforme et anonymisé.
- **Fiche** : compte (e-mail vérifié ou non, langue, création, dernière connexion), sécurité (2FA active — secret posé **et** confirmé —, nombre de sessions actives et dernière activité, identités SSO par fournisseur, admin plateforme oui/non), organisations avec plan, rôle et date d'arrivée. Alerte si le compte est anonymisé ou si sa suppression est programmée.
- **Aucun secret servi** : ni hash de mot de passe, ni secret TOTP, ni code de secours, ni jeton, ni `subject` SSO. Colonnes explicites dans le service, liste blanche dans le transformer.
- **`is_platform_admin` est affiché, pas modifiable** : il reste posé par `node ace admin:grant` seulement.
- **Sessions actives** : comptées par `UserSessionService.listActive`, la même règle que l'écran « Sessions » des réglages (non révoquées, actives depuis moins de 30 jours ou adossées à un remember-me valide).
- **Navigation** : onglet « Utilisateurs » dans `AdminShell`. Les membres de la fiche organisation renvoient vers la fiche utilisateur, et inversement.
- **Code** : `AdminUsersController` → `AdminUserService` (colonnes explicites, organisations de la page en une requête), `admin_user_transformer` pour la fiche, types dans `shared/types/admin.ts`, constantes dans `shared/constants/admin.ts`, erreur `AdminUserNotFoundError` (`DomainError`, dans `app/exceptions/platform_admin_errors.ts`).
- **i18n** : `admin.nav.users`, `admin.users.*` et `flash.admin.userNotFound`, en EN et en FR.
- **Pas d'entrée dans la base de connaissance du copilote** : c'est un outil interne, invisible des clients.
- **Tests** : `tests/functional/admin/users.spec.ts` (404 pour un anonyme et pour un admin d'organisation, liste, démo et anonymisés exclus, recherche, filtres, valeurs inconnues, pagination, fiche complète, sessions actives, aucun secret dans la réponse, compte anonymisé consultable, compte absent ou démo) et `tests/inertia/admin_users.spec.ts` (tableau, pastilles, état vide, pagination qui garde les filtres, filtres qui ramènent en page 1, fiche). `admin_back_office.spec.ts` couvre le nouvel onglet, `admin_organizations.spec.ts` le lien des membres vers leur fiche.
