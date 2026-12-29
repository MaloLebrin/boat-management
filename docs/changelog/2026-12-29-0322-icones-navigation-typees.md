# 2026-12-29 — Navigation : icônes manquantes, tracés dans un module et noms typés (#1174)

« Abonnements » (back-office) et « Factures » s'affichaient sans icône, leur libellé décalé à gauche.

- **Cause.** Les deux menus citaient `receipt`, que `NavIcon.vue` ne savait pas dessiner : la prop `name: string` acceptait n'importe quel nom, sans erreur. La PR #1178 le corrigeait déjà, mais elle a été mergée dans la branche de #1170 et n'a jamais atteint `main` : son contenu est repris ici.
- **Module.** Les tracés passent dans `inertia/components/layout/nav_icon_paths.ts` (`NAV_ICON_PATHS` : nom → liste de tracés `d`). `NavIcon.vue`, à la limite des 250 lignes, n'en rend plus qu'un `<svg>` générique, marqué `aria-hidden` (le libellé est toujours écrit à côté). Rendu inchangé pour les 15 icônes existantes ; le cercle de `compass` devient un tracé équivalent.
- **Noms typés.** `NavIconName` est tiré des clés du module et utilisé par `NavIcon`, `NavItem`, `use_nav_sections.ts` et `use_admin_nav.ts` : un nom sans tracé échoue au `pnpm typecheck`.
- **Icônes ajoutées.** `receipt` pour Factures ; dans le back-office, une icône dédiée par rubrique : `building` (Organisations), `mail` (Messages), `credit-card` (Abonnements), `sparkles` (IA), `stack` (Jobs), `sliders` (Feature flags), `clipboard-list` (Journal).
- **Tests.** `tests/inertia/nav_icon.spec.ts` monte `NavIcon` pour chaque entrée des deux menus (tous rôles, barre mobile et réglages compris) et vérifie qu'un tracé est rendu.
