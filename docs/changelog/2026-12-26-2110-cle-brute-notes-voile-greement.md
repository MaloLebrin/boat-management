# 2026-12-26 — Formulaires de voile et de gréement : libellé des notes traduit (#1291)

Les formulaires de voile et de gréement affichaient « boats.equipment.notes.label » à la place du libellé du champ des notes, et « boats.equipment.notes.placeholder » dans le champ vide.

- **Cause.** `BoatEquipmentSailFields.vue` et `BoatEquipmentRigFields.vue` appelaient `boats.equipment.notes.*`, alors que ces textes vivent dans `equipment.json` (`equipment.notes.*`). `t()` rend la clé telle quelle quand elle n'existe pas. Le garde-fou `i18n_key_namespaces.spec.ts` connaissait ces deux clés, mais les exemptait.
- **Correctif.** Les deux formulaires utilisent `equipment.notes.label` et `equipment.notes.placeholder`, comme les autres équipements. Aucune clé ajoutée.
- **Même défaut ailleurs.** `HomeDemoSection.vue` (section de démo, actuellement retirée de la page d'accueil) appelait `t('loading')` au lieu de `t('common.loading')`.
- **Tests.** `i18n_key_namespaces.spec.ts` n'a plus de liste d'exemptions et contrôle aussi les clés sans point et celles d'un ternaire (`t(x ? 'a' : 'b')`), qu'il ignorait : toute clé littérale passée à `t()` dans `inertia/` doit exister en français et en anglais.
