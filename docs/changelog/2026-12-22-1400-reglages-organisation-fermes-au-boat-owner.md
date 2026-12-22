# 2026-12-22 — Réglages : les onglets organisation sont fermés au boat_owner (#1188)

Un `boat_owner` (client externe, aucune capability — #845) ouvrait `/settings/billing` et y lisait le plan, l'abonnement Stripe (statut, échéance) et la consommation de l'organisation (bateaux, membres, stockage, tokens IA). `/settings/import` et `/settings/exports` lui répondaient aussi 200, et `SettingsShell` lui affichait ces deux onglets dès que le plan ouvrait les exports.

- **Cause.** `SettingsController.billing` ne vérifie volontairement aucune capability : la page reste lisible par les membres internes, CTA masqués (#843). Rien ne distinguait un client externe d'un membre interne sur les réglages.
- **Correctif.** `start/routes/settings.ts` sépare les **réglages personnels** (`/settings/me` et ses sous-routes, 2FA, sessions, `/settings/notifications`, profil, mot de passe, langue, thème) des **onglets organisation** (org, membres, facturation et toutes ses sous-routes, IA, journal d'audit, API, marque, exports, import, tags). Le second groupe passe par `middleware.staffSettings()`, qui interroge la nouvelle policy `OrganizationPolicy.accessOrganizationSettings` : rôles `STAFF_ROLES` seuls (`admin`, `member`, `mechanic`, dans `shared/types/permissions.ts`).
  - En lecture, un `boat_owner` est **redirigé vers `/owner/boats`**, comme sur les autres pages staff (`boatOwnerPortalRedirect`, #396) ; sans organisation, 404.
  - En écriture, la réponse Bouncer habituelle (403 en JSON, flash + retour sur un formulaire).
  - Les membres internes, `mechanic` compris, gardent `/settings/billing` (#843).
  - `/settings/members` et `/settings/org` renvoient désormais le `boat_owner` sur son portail au lieu de la page 403 (#761).
- **Front.** `SettingsShell` n'affiche plus à un rôle hors `STAFF_ROLES` que « Mon compte » et « Notifications ».
- **Tests.** `tests/functional/settings/boat_owner_settings_access.spec.ts` (chaque page organisation refusée au `boat_owner`, me/notifications ouvertes, billing ouvert au member et au mechanic), `tests/inertia/settings_shell.spec.ts`.
