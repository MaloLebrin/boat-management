# 2026-12-22 — Messages de validation traduits depuis validator.json (#1219)

Les erreurs de validation VineJS s'affichaient en anglais (« The email field must be a valid email address »), même pour un utilisateur en français, sur tous les formulaires qui passent par `request.validateUsing()`.

- **Cause.** `DetectUserLocaleMiddleware` créait le fournisseur de messages global sans préfixe : `@adonisjs/i18n` cherchait alors sous `validator.shared.*`, absent de `resources/lang/{en,fr}/validator.json`, et VineJS retombait sur ses messages par défaut.
- **Correctif.** Le fournisseur global reçoit le préfixe `'validator'` : les messages sont lus sous `validator.messages.*` et les libellés sous `validator.fields.*`, dans la locale de la requête. Le contournement local de `OrganizationInvitationsController::store` (#1217) est retiré.
- **Clés ajoutées (en + fr).** Règles utilisées par l'app et absentes du fichier : `regex`, `url`, `min`, `max`, `decimal`, `boolean`, `object`, `array`, `array.minLength`, `array.maxLength`, `distinct`, `fixedLength`, `startsWith`, `date.afterField`, `file`, `file.size`, `file.extname`. La clé morte `unique` devient `database.unique`, le nom que signale la règle `.unique()` de Lucid. `acceptTerms.required` et `consent.required` reprennent le message de `accepted` : une case non cochée n'est pas envoyée, c'est `required` qui échoue.
- **Non concernés.** Les messages posés à la main par les controllers (`validator.settings.*`, `validator.twoFactor.*`, `validator.billing.*`, `validator.maintenanceTasks.*`) passent par `i18n.t()` avec leur clé complète : rendu inchangé.
- **API.** Les réponses JSON de validation de `/api/**` suivent elles aussi la locale de la requête (anglais par défaut), avec les messages de `validator.json`.
- **Tests.** `tests/functional/i18n/validation_messages.spec.ts` : e-mail invalide en `fr` et en `en`, message propre au champ (`acceptTerms`), `database.unique`, interpolation de `{min}`, et invitation `boat_owner` sans bateau en `fr` sans le contournement local.
- **Doc.** `docs/frontend/i18n.md`, section « Messages de validation VineJS ».
