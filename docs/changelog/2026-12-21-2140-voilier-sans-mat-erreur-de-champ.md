# 2026-12-21 — Création de bateau : un voilier sans hauteur de mât n'est plus une erreur 500

Repéré en reproduisant le bug du formulaire bateau : choisir « Voilier » sans renseigner la hauteur de mât faisait échouer la création en 500, et la saisie était perdue.

- **Cause.** La règle « hauteur de mât obligatoire pour un voilier » ne vivait que dans `BoatHullService` (`InvalidBoatHullError`). Ni `BoatsController.store`, ni `update`, ni le handler ne rattrapaient cette erreur.
- **Correctif.** La règle passe dans `createBoatValidator` et `updateBoatValidator` (`requiredWhen('propulsionType', '=', 'sailboat')`) : l'erreur s'affiche sous le champ « Hauteur de mât » et la saisie est conservée. La garde du service reste en place, comme filet de sécurité. Message dédié `validator.messages.mastHeightM.required` dans les deux locales.
- **Tests.** `tests/functional/boats/boats_validation.spec.ts` : un voilier sans mât est refusé en erreur de champ, sans création ; un voilier avec mât et un bateau à moteur sans mât passent.
