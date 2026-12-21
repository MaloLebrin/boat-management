# 2026-12-21 — Navigation : tracés des icônes dans un module, icônes du back-office (#1174)

`NavIcon.vue` était à 249 lignes pour une limite de 250 : chaque icône y occupait un bloc `<svg>` d'une quinzaine de lignes, et plus aucune ne pouvait être ajoutée.

- **Module.** Les tracés passent dans `inertia/components/layout/nav_icon_paths.ts` (`NAV_ICON_PATHS` : nom → liste de tracés `d`). `NavIcon.vue` n'en rend qu'un `<svg>` générique, marqué `aria-hidden` (le libellé est toujours écrit à côté). Ajouter une icône revient à ajouter une entrée au module.
- **Rendu inchangé** pour les 15 icônes existantes. Le cercle de `compass` est désormais un tracé équivalent.
- **Factures.** L'entrée « Factures » citait l'icône `receipt`, qui n'existait pas : elle s'affichait sans icône. Elle a maintenant son ticket de caisse.
- **Back-office (#1170).** Chaque rubrique a une icône dédiée :
  - Organisations : `building` ;
  - Messages : `mail` ;
  - Abonnements : `credit-card` ;
  - IA : `sparkles` ;
  - Jobs : `stack` ;
  - Feature flags : `sliders` ;
  - Journal : `clipboard-list`.
- **Tests.** `tests/inertia/nav_icon.spec.ts` :
  - un tracé rendu par entrée, et rien pour un nom inconnu ;
  - chaque nom d'icône cité dans `inertia/` existe (le test aurait détecté `receipt`) ;
  - les rubriques du back-office ont des icônes distinctes.
