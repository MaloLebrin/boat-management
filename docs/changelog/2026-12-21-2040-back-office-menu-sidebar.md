# 2026-12-21 — Back-office : le menu admin remplace la sidebar (#1170)

Sur `/admin/*`, la sidebar affichait toujours la navigation métier (flotte, maintenance…), et les rubriques du back-office formaient une barre horizontale en haut de page. Les deux contextes se mélangeaient.

- **Sidebar et tiroir mobile.** Sur `/admin` et ses sous-écrans, `AsideMenu` et `MobileSidebarDrawer` affichent seulement les rubriques du back-office (`AdminSidebarNav.vue`) : tableau de bord, organisations, utilisateurs, messages, abonnements, IA, jobs, feature flags et journal.
  La section s'intitule « Back-office » (`nav.platformAdmin`), car le bandeau de la page dit déjà « Back-office plateforme ». C'est une liste nommée par son titre (`aria-labelledby`), sans `<nav>` imbriqué dans celui de la sidebar. La clé `admin.shell.navLabel`, devenue inutile, est retirée.
- **Garde.** La bascule exige aussi `isPlatformAdmin`. Le serveur répond déjà 404 sur `/admin/*` à tout autre visiteur, avec un layout sans sidebar ; la garde évite d'exposer les rubriques si une page de ce préfixe passait un jour par le layout par défaut.
- **Pied de sidebar.** L'assistant, l'entrée « Back-office » et Réglages disparaissent. Le seul lien restant est « Retour à l'application » (`AdminBackToAppLink.vue`, clé `nav.backToApp`), vers le tableau de bord. Le profil et la déconnexion ne changent pas.
- **Mobile.** La barre de raccourcis du bas (`MobileBottomNav`) est masquée dans le back-office.
- **`AdminShell`.** Il perd sa barre d'onglets horizontale et garde le bandeau « Back-office plateforme ».
- **Code.** La liste des rubriques et leur état actif sont déplacés dans `inertia/composables/use_admin_nav.ts` (`isAdminArea`, `adminLinks`, `isAdminLinkActive`).
- **Hors `/admin`.** Rien ne change.
- **Tests.** Vitest :
  - `AdminSidebarNav` : rubriques, état actif, événement `navigate`, liste nommée par son titre ;
  - lien de retour et ses libellés EN/FR ;
  - `admin_sidebar_swap.spec.ts` monte `AsideMenu` et `MobileSidebarDrawer` : bascule sur `/admin`, pied réduit, menu habituel ailleurs, pas de bascule pour un non-admin plateforme, fermeture du tiroir ;
  - barre du bas masquée sur `/admin/*`, pas sur `/administration` ni pour un non-admin plateforme.
