# 2026-12-23 — Le statut choisi pour un moteur, une voile ou un gréement est enregistré (#1256)

Les formulaires d'ajout et de modification proposaient un champ « Statut », mais la valeur choisie était perdue sans message d'erreur.

- **Cause.** `BoatEngineService`, `BoatSailService` et `BoatRigService` ne lisaient pas `payload.status`.
- **Correctif.** Les trois services enregistrent le statut, à la création (`POST /boats/:boatId/engines`, `POST /boats/:boatId/sails`, `PUT /boats/:boatId/rig`) et à la modification (`PUT`).
- **Statut absent de la requête.** `equipmentBodyTo*Payload` le remplaçait par `operational`, ce qui aurait remis en service un équipement « En maintenance ». Il reste maintenant `undefined` : `operational` à la création, inchangé à la modification.
- **Tests.** `tests/functional/boats/equipment_form_status.spec.ts`, quatre cas pour chacun des trois types d'équipement.
