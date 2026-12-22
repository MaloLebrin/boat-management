# 2026-12-22 — Tests : la liste des clients ne dépend plus d'un nom tiré au hasard (#1226)

- **Cause.** `clients.spec.ts` vérifiait que « Bob » ou « Marie » n'apparaissaient nulle part dans le HTML de `/clients`, alors que l'utilisateur et l'organisation de test portent des noms `faker` qui les contiennent parfois.
- **Correctif.** Les trois tests (isolation entre organisations, recherche par nom, recherche par e-mail) comparent la liste exacte des lignes servies dans la prop `clients`. Ils sont aussi plus stricts : une ligne en trop, quel que soit son nom, les fait échouer.
