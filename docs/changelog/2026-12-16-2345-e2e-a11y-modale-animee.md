# 2026-12-16 — E2E : l'audit axe d'une modale attend la fin de son animation

- **Symptôme** : en local, `pnpm test:e2e` échouait à tous les coups sur « aucune violation
  serious/critical dans une modale ouverte » (`color-contrast` 4,25:1 sur le bouton danger). La
  CI, plus lente, passait.
- **Cause** : axe tournait pendant l'animation d'entrée `modalIn` de `BaseModal`, qui joue sur
  l'opacité. Le contraste était donc mesuré sur des couleurs mélangées au fond.
- **Correctif** : avant de lancer axe, le test attend que le panneau animé de la modale (parent
  du `role="dialog"`) n'ait plus d'animation (`getAnimations()`). Aucun changement d'UI. Le
  contraste réel du bouton danger est de 4,8:1 : il passe le seuil de 4,5:1, mais de peu.
- **Docs** : `docs/dev/testing.md`, section « Trois pièges mesurés ».
