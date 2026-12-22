# 2026-12-22 — Maintenance : deux erreurs de saisie affichaient la clé brute (#1187)

`BoatMaintenancesController.store` flashe `flash.maintenance.<errorCode>` quand `BoatMaintenanceService.createForBoat` lève `BoatMaintenanceValidationError`. Deux codes n'avaient pas de clé : le toast affichait `flash.maintenance.engineCaptionRequired` (sujet « Moteur » sans libellé ni moteur choisi) ou `flash.maintenance.safetyEquipmentNotBelongs` (équipement de sécurité d'un autre bateau).

- **Correctif.** Clés `flash.maintenance.engineCaptionRequired` et `flash.maintenance.safetyEquipmentNotBelongs` ajoutées en `en` et `fr` (vouvoiement ; « libellé », comme le champ du formulaire et `sailCaptionRequired`).
- **Garde-fou.** Les codes sont désormais listés dans `BOAT_MAINTENANCE_VALIDATION_ERROR_CODES` (`shared/types/maintenance.ts`), qui type `BoatMaintenanceValidationError.errorCode` : lever un code absent de la liste ne compile plus.
- **Sans changement de comportement** par ailleurs : le domaine maintenance n'est pas migré vers `DomainError`, le controller garde son `catch`.
- **Tests.** `tests/unit/exceptions/maintenance_flash_keys.spec.ts` vérifie que chaque code a sa clé dans les deux locales ; `tests/functional/maintenance/maintenance_events.spec.ts` vérifie le message traduit du cas « Moteur sans libellé » (EN et FR) et de l'équipement de sécurité étranger. Tous échouaient avant le correctif.
