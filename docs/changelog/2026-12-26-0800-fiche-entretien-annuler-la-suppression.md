# 2026-12-26 — Fiche d'entretien : « Annuler » n'efface plus la fiche (#1288)

Sur une fiche d'entretien, refuser la confirmation de suppression supprimait quand même la fiche.

- **Cause.** `BoatMaintenanceSheetCard.vue` appelait `preventDefault()` dans le `@submit` du `<Form>` Inertia. Ce composant envoie sa visite sans lire `defaultPrevented` : la réponse à la confirmation était ignorée.
- **Correctif.** La confirmation passe par `onBefore`, qui annule la visite quand il renvoie `false`. Refuser n'envoie plus aucune requête ; confirmer supprime la fiche comme avant.
- **Portée.** Aucun autre `<Form>` d'`inertia/` ne présentait ce défaut : les autres confirmations sont vérifiées avant d'appeler le routeur ou passent par `BaseConfirmModal`.
- **Garde-fou.** Une règle ESLint refuse `preventDefault()` et `.prevent` dans le `@submit` d'un `<Form>` Inertia (`docs/frontend/ui-map.md`).
- **Tests.** `boat_maintenance_sheet_card.spec.ts` monte le vrai `<Form>` et observe les requêtes envoyées. Il remplace deux cas de `confirm_before_delete.spec.ts` qui, avec un faux `<Form>`, passaient malgré le défaut. `inertia_form_submit_lint.spec.ts` couvre la règle ESLint.
