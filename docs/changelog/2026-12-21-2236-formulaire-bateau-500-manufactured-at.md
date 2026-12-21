# 2026-12-21 — Formulaire bateau : plus de 500 sur la création et la modification (#1203)

Sur `main`, `/boats/new` et `/boats/:id/edit` renvoyaient une 500 (`ReferenceError: manufacturedAt is not defined`) : on ne pouvait plus ajouter ni modifier un bateau.

- **Cause.** Deux PR mergées à la suite se contredisaient. #1177 a supprimé le champ « Date de fabrication » et son `ref` `manufacturedAt` de `BoatFormHullFields.vue`. #1179, écrite avant, passait encore `manufacturedAt` à `useBoatFormDraft(...)`. Le SSR plantait dès le `setup` du composant.
- **Correctif.** `manufacturedAt` est retiré de l'objet passé à `useBoatFormDraft`. Le brouillon n'a pas de type propre à ce champ : rien d'autre à retirer. `manufacturedAt` du gréement (`BoatEquipmentRigFields`) est un autre champ et ne change pas.
- **CI.** `pnpm typecheck` (`vue-tsc`), les 9 tests Vitest de `boat_form_draft.spec.ts` et `boat_form_home_port.spec.ts`, et les e2e du formulaire bateau repassent au vert.
