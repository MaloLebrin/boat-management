# 2026-12-26 — Pluriels ICU affichés bruts à l'écran (#1278)

Sur `/settings/org`, `/admin/organizations`, `/admin/jobs`, `/admin/subscriptions` et d'autres écrans, le texte affiché était la syntaxe elle-même : `{count, plural, =0 {…} one {…} other {…}}`.

- **Cause.** L'expression régulière de `t()` (`inertia/composables/use_t.ts`) n'acceptait que des branches nommées (`one`, `other`) sans accolade à l'intérieur. Une branche exacte (`=0 {…}`) ou une variable dans une branche (`{formatted}`) empêchait de résoudre tout le pluriel. Les appels, eux, passaient bien les variables attendues.
- **Correctif.** `t()` lit désormais le pluriel en suivant les accolades : les branches exactes priment sur la catégorie, et une branche peut contenir `#`, des variables ou un autre pluriel. Aucune traduction modifiée, aucune dépendance ajoutée.
- **Écrans corrigés.** Double authentification (organisation et codes de secours), tags, relances de facture, points de navigation, certifications d'équipage du tableau de bord, filtre du plan de port, et les compteurs du back-office (organisations, comptes, messages, abonnements, jobs, actions).
- **Tests.** `tests/inertia/i18n_plural_messages.spec.ts` résout toutes les clés à pluriel servies au navigateur, dans les deux locales, et échoue s'il reste de la syntaxe ICU ; il vérifie aussi que les appels à clé littérale passent les variables du pluriel ; cas unitaires ajoutés dans `tests/inertia/use_t.spec.ts`.
