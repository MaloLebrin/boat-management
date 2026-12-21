# 2026-12-21 — Formulaire bateau : retrait d'un reste de « Date de fabrication » (#1177, #1179)

#1177 a supprimé le champ « Date de fabrication » du formulaire bateau. #1179, mergée ensuite, ajoutait le brouillon du formulaire (`useBoatFormDraft`) et lui passait encore `manufacturedAt`. Ce champ n'existait plus : `BoatFormHullFields.vue` levait donc `ReferenceError: manufacturedAt is not defined` au montage.

- **Effet.** Le job `typecheck` (`vue-tsc`, TS18004) et 9 tests de `test-frontend` (`boat_form_draft.spec.ts`, `boat_form_home_port.spec.ts`) échouaient sur `main`, donc sur toutes les PR.
- **Correctif.** `manufacturedAt` est retiré des champs passés à `useBoatFormDraft()`. Le champ homonyme du gréement (`BoatEquipmentRigFields.vue`) est indépendant et reste.
- **Tests.** Les 9 tests repassent. Suite `vitest` complète : 4405 passés. `pnpm typecheck` OK.
- Corrigé dans la PR de #1180, à la demande du mainteneur.
