# 2026-12-22 — Le brouillon du formulaire bateau ne référence plus « Date de fabrication »

Après #1179 (brouillon du formulaire bateau, #571) et #1177 (suppression de « Date de fabrication »), `main` ne compilait plus. #1177 avait retiré le champ `manufacturedAt` de `BoatFormHullFields.vue`, mais #1179 l'avait ajouté à la liste des champs gardés par `useBoatFormDraft`. Les deux PR ont été mergées l'une après l'autre sans conflit textuel.

- **Symptôme.** `vue-tsc` échouait (`TS18004: No value exists in scope for the shorthand property 'manufacturedAt'`) et le formulaire bateau plantait au montage. Cela cassait `typecheck`, les tests Vitest `boat_form_draft` / `boat_form_home_port` et les e2e du formulaire bateau sur toutes les branches.
- **Correctif.** `manufacturedAt` est retiré des champs du brouillon. Le champ n'existe plus, ni en base ni dans le formulaire.
- **Tests.** `vue-tsc` passe. `tests/inertia/boat_form_draft.spec.ts` et `tests/inertia/boat_form_home_port.spec.ts` repassent au vert (9/9).
