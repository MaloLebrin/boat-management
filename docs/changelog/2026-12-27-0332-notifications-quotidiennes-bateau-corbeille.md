# 2026-12-27 — Notifications quotidiennes : un bateau dans la corbeille ne les bloque plus (#1325)

- **Cause.** Un bateau dans la corbeille garde ses tâches, documents, équipements de sécurité et réservations, mais n'est plus chargé avec eux. `NotificationScanService` lisait alors un bateau absent : le scan échouait et l'organisation ne recevait plus aucune notification quotidienne. Le rappel de la veille aux équipiers avait le même défaut.
- **Correctif.** Ces lectures écartent les bateaux dans la corbeille dès la requête (`whereBoatAlive`). Un bateau restauré retrouve ses notifications.
- **Tests.** `tests/functional/notifications/scan_trash.spec.ts` : pour chaque lecture du scan et pour le rappel de la veille, seul le bateau hors corbeille est signalé.
