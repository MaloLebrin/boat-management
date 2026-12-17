# 2026-12-17 — Back-office plateforme : écran Organisations (#1123)

Deuxième lot de l'espace d'administration plateforme (série ouverte par #1121). Retrouver une organisation cliente sans passer par la base.

- **Routes** (groupe `/admin`, derrière `middleware.platformAdmin()` : **404** pour tout autre visiteur, anonyme et admin d'organisation compris) :
  - `GET /admin/organizations` (`admin.organizations.index`) : liste paginée (25 par page, les plus récentes d'abord). Recherche `q` sur le nom et le slug, insensible à la casse, avec `%`/`_` échappés. Filtres `plan` (`starter`/`pro`/`enterprise`) et `deletion` (`pending` : suppression programmée, `none` : sans). Une valeur inconnue est ignorée, la page est bornée.
  - `GET /admin/organizations/:id` (`admin.organizations.show`, `id` numérique) : fiche en lecture seule. Une organisation absente, ou la démo, renvoie vers la liste avec le flash `flash.admin.organizationNotFound`.
- **Liste** : nom, slug, plan, statut de l'abonnement Stripe, nombre de membres, bateaux hors corbeille, stockage utilisé, date de création, pastille « Suppression programmée ».
- **Fiche** : compteurs (membres, bateaux, stockage, tokens IA du mois), identité (slug, type, taille de flotte déclarée, devise, 2FA obligatoire, domaine SSO, date de création), plan et abonnement (statut, périodicité, renouvellement ou fin en cas de résiliation programmée), modules avec « offert » pour les modules accordés, exceptions de feature flags (libellé résolu côté serveur, lien vers l'écran du flag) et membres (nom, e-mail, rôle, date d'arrivée). Aucun champ sensible n'est servi.
- **La démo publique est exclue** de la liste et de la fiche, comme sur le tableau de bord.
- **Navigation** : onglet « Organisations » dans `AdminShell`. Les « Dernières inscriptions » du tableau de bord renvoient vers la fiche.
- **Code** : `AdminOrganizationsController` → `AdminOrganizationService` (colonnes explicites, compteurs en sous-requêtes), `admin_organization_transformer` pour la fiche, types dans `shared/types/admin.ts`, constantes dans `shared/constants/admin.ts`, erreur `AdminOrganizationNotFoundError` (`DomainError`, dans `app/exceptions/platform_admin_errors.ts`).
- **i18n** : `admin.nav.organizations`, `admin.organizations.*` et `flash.admin.organizationNotFound`, en EN et en FR.
- **Pas d'entrée dans la base de connaissance du copilote** : c'est un outil interne, invisible des clients.
- **Tests** : `tests/functional/admin/organizations.spec.ts` (404 pour un anonyme et pour un admin d'organisation, liste et compteurs, démo exclue, recherche, filtres, valeurs inconnues, pagination, fiche complète, absence de champs sensibles, organisation absente ou démo) et `tests/inertia/admin_organizations.spec.ts` (tableau, pastilles, état vide, pagination qui garde les filtres, filtre qui ramène en page 1, fiche). `tests/inertia/admin_back_office.spec.ts` couvre en plus le nouvel onglet et le lien des dernières inscriptions.
