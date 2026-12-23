# 2026-12-23 — La saisie faite avant l'hydratation part avec la demande de réservation (#1252)

Sur une connexion lente, un client pouvait remplir la demande de la page publique de réservation avant que Vue ne prenne la main. Son nom, son e-mail et son téléphone s'effaçaient. Son message et son consentement restaient à l'écran, mais n'étaient pas dans l'état du formulaire.

- **Cause.** `v-model` n'apprend une valeur que par les événements `input` et `change` ; ceux d'avant l'hydratation étaient perdus.
- **Correctif.** `PublicBookingRequestForm.vue` lit les champs du HTML serveur au `setup`. Chaque champ porte maintenant un `name`.
- **Code commun.** La lecture est dans `inertia/utils/typed_draft.ts` (`readTypedDraft`, `draftText`), partagée avec le formulaire de contact (#1246), dont le comportement ne change pas.
- **Tests.** `tests/browser/public_booking_before_hydration.spec.ts` retarde l'hydratation, puis vérifie l'écran et la réservation enregistrée ; `tests/inertia/typed_draft.spec.ts` couvre la lecture.
