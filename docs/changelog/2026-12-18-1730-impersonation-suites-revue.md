# 2026-12-18 — Impersonation en lecture seule : suites de la revue (#1141)

Corrections apportées à la PR #1149 après revue.

- **Bandeau sur tous les layouts** : `ImpersonationBanner` est aussi monté dans `auth.vue` (paiement public, invitation, désabonnement), `public.vue` (marketing) et `booking.vue` (réservation publique). Le layout `error` reprenait déjà `default.vue` pour un compte connecté.
- **Horloge du navigateur en avance** : à l'échéance, le rechargement n'était tenté qu'une fois ; parti avant l'échéance côté serveur, il laissait le bandeau à 0:00. Il est désormais relancé toutes les 15 s tant que la prop `impersonation` est servie.
- **Fin consignée une seule fois** : deux requêtes simultanées après l'échéance (deux onglets) ou un ancien cookie rejoué écrivaient chacune une entrée `userImpersonationEnded`. `AdminImpersonationService.end()` prend un verrou consultatif de transaction propre à l'impersonation et n'écrit pas une fin déjà consignée.
- **Garde des lectures refusées** : `tests/unit/hygiene/impersonation_restricted_routes.spec.ts` lit la table de routage. Chaque route refusée doit exister et rester couverte par `IMPERSONATION_RESTRICTED_ROUTES` ; toute nouvelle route `GET` qui ressemble à un export, un téléchargement ou un lien d'e-mail doit être classée.
- **Tests** : jeton Signal K, flux iCal (flotte et bateau) et lien de paiement masqués, `HEAD` sur un écran refusé, fin unique en concurrence et au rejeu (`tests/functional/admin/impersonation_secrets.spec.ts`, helpers communs dans `impersonation_helpers.ts`) ; bandeau des layouts `auth`, `public`, `booking` (`tests/inertia/impersonation_layouts.spec.ts`) ; nouvel essai de rechargement (`tests/inertia/impersonation_banner.spec.ts`).
