# 2026-12-27 — Journal de bord, carburant, incidents et planning d'équipage : plus d'erreur avec un bateau dans la corbeille (#1326)

- **Cause.** Un bateau dans la corbeille garde ses sorties, pleins, incidents et réservations, mais n'est plus chargé avec eux. Ces écrans lisaient alors le nom d'un bateau absent et répondaient en erreur 500 pour toute l'organisation.
- **Correctif.** `NavigationService` et `CrewPlanningService` écartent les bateaux dans la corbeille dès la requête (`whereBoatAlive`), comme le tableau de bord (#1059) : `/navigation/logbook`, `/navigation/fuel`, `/navigation/incidents`, `/crew/planning`, conflits d'affectation, historique d'un équipier et prochaines affectations lues par l'assistant.
- **À noter.** La réservation d'un bateau dans la corbeille n'occupe plus son équipier. Si le bateau est restauré, un chevauchement éventuel est signalé dans le bloc Équipage.
- **Tests.** `tests/functional/navigation/fleet_pages_trash.spec.ts`.
