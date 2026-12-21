# 2026-12-21 — Back-office : le menu admin remplace la sidebar (#1170)

Sur `/admin/*`, la sidebar affichait toujours la navigation métier (flotte, maintenance…), et les rubriques du back-office formaient une barre horizontale en haut de page. Les deux contextes se mélangeaient.

- **Sidebar et tiroir mobile.** Sur `/admin` et ses sous-écrans, `AsideMenu` et `MobileSidebarDrawer` affichent seulement les rubriques du back-office (`AdminSidebarNav.vue`) : tableau de bord, organisations, utilisateurs, messages, abonnements, IA, jobs, feature flags et journal.
- **Pied de sidebar.** L'assistant, l'entrée « Back-office » et Réglages disparaissent. Le seul lien restant est « Retour à l'application » (`AdminBackToAppLink.vue`, clé `nav.backToApp`), vers le tableau de bord. Le profil et la déconnexion ne changent pas.
- **Mobile.** La barre de raccourcis du bas (`MobileBottomNav`) est masquée dans le back-office.
- **`AdminShell`.** Il perd sa barre d'onglets horizontale et garde le bandeau « Back-office plateforme ».
- **Code.** La liste des rubriques et leur état actif sont déplacés dans `inertia/composables/use_admin_nav.ts` (`isAdminArea`, `adminLinks`, `isAdminLinkActive`).
- **Hors `/admin`.** Rien ne change.
- **Tests.** Vitest : rubriques, état actif et événement `navigate` de `AdminSidebarNav` ; lien de retour et ses libellés EN/FR ; bascule dans la sidebar desktop et le tiroir ; barre du bas masquée sur `/admin/*` et pas sur `/administration`.
