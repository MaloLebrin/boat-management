# 2026-12-29 — Back-office : garde et accessibilité de la sidebar (#1170)

Ces correctifs de relecture du menu du back-office ont été poussés juste après le merge de la PR #1171 et n'étaient jamais arrivés sur `main`. Ils complètent l'entrée `2026-12-21-2040-back-office-menu-sidebar.md`.

- **Garde.** `isAdminArea` (`inertia/composables/use_admin_nav.ts`) exige maintenant `isPlatformAdmin`, en plus d'un chemin `/admin/*`. Le serveur répond déjà 404 à tout autre visiteur, avec un layout sans sidebar ; la garde évite d'afficher les rubriques si une page de ce préfixe passait un jour par le layout par défaut. Elle vaut pour la sidebar, le tiroir mobile et la barre du bas.
- **Accessibilité.** `AdminSidebarNav.vue` ne rend plus de `<nav>` : `NavScrollArea` en fournit déjà un. La liste est nommée par son titre (`aria-labelledby`, identifiant tiré de `useId()`, stable entre le serveur et l'hydratation).
- **Titre.** La section s'intitule « Back-office » (`nav.platformAdmin`), car le bandeau de la page dit déjà « Back-office plateforme ». La clé `admin.shell.navLabel`, devenue inutile, est retirée des deux locales.
- **Tests.** `tests/inertia/admin_sidebar_swap.spec.ts` monte `AsideMenu` et `MobileSidebarDrawer`, à la place d'une lecture du code source : bascule sur `/admin`, pied réduit, menu habituel ailleurs, pas de bascule pour un non-admin plateforme, fermeture du tiroir. `mobile_bottom_nav.spec.ts` couvre aussi le non-admin plateforme.
