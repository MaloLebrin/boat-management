# 2026-12-16 — E2E : l'audit axe d'une modale attend la fin de son animation

- **Symptôme** : en local, `pnpm test:e2e` échouait à tous les coups sur « aucune violation
  serious/critical dans une modale ouverte » (`color-contrast` 4,25:1 sur le bouton danger). La
  CI, plus lente, passait.
- **Cause** : axe tournait pendant l'animation d'entrée `modalIn` de `BaseModal`, qui joue sur
  l'opacité. Le contraste était donc mesuré sur des couleurs mélangées au fond.
- **Correctif** : le test attend que Vue retire `modal-panel-enter-active` et
  `modal-overlay-enter-active` avant de lancer axe. Aucun changement d'UI.
- **Docs** : `docs/dev/testing.md`, section « Trois pièges mesurés ».
