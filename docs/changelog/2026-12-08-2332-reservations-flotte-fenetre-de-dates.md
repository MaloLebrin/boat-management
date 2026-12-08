# 2026-12-08 — Réservations de la flotte : fenêtre de dates et « Afficher plus ancien » (#1069)

Audit d'architecture A-12 : la page `/reservations` chargeait toutes les
réservations jamais créées par l'organisation, liste qui grossit avec l'âge de
la flotte.

- **Fenêtre par défaut.** `BoatReservationService.listForOrg` prend désormais
  `{ boatId, type, since }` et ne garde que les réservations qui se terminent à
  partir de `since` : par défaut le 1er du mois, six mois en arrière. Les
  réservations en cours et à venir restent toutes visibles.
- **Route.** `GET /reservations?since=YYYY-MM-DD` (cumulable avec `boatId` et
  `type`). Une valeur invalide ou antérieure à 1970 retombe sur la fenêtre par
  défaut. La coupure SQL part de minuit UTC la veille de `since`, pour ne
  jamais exclure une réservation qui se termine ce jour-là en heure locale.
- **Props.** `since`, `olderSince`, `hasOlderReservations` (requête `LIMIT 1`
  qui suit les filtres).
- **UI.** Nouveau `ReservationsWindowBar.vue` : « Réservations affichées à
  partir du … » et bouton « Afficher plus ancien » (recul de six mois) en
  `router.get` + partial reload. La frise signale un mois qui commence avant la
  fenêtre ; la liste vide renvoie vers « Afficher plus ancien » s'il reste des
  réservations antérieures. Libellés FR/EN dans `reservations.fleet.window.*`
  et `reservations.empty.fleetWindowDescription`.
- **Assistant.** `list_commercial` (`kind=reservations`) applique la même
  fenêtre, accepte un argument `since` pour consulter l'historique et renvoie
  la borne utilisée ; fiche `reservations` de la base de connaissance
  mise à jour.
- **Tests.** `tests/functional/reservations/fleet_window.spec.ts` (fenêtre,
  `since` explicite ou invalide, indicateur filtré, nombre de requêtes
  identique avec 1 et 25 réservations), `tests/unit/helpers/fleet_reservations_window.spec.ts`,
  cas Vitest du partial reload dans `tests/inertia/reservations_index.spec.ts`.
  Les cas existants datés en dur ouvrent la fenêtre via `?since=2024-01-01`.
- **Reste à faire (même issue).** Les historiques par bateau — journal de bord
  (`navigation_log_service`), maintenance (`boat_maintenance_service`),
  carburant (`boat_fuel_log_service`), incidents et inspections — ne sont pas
  encore bornés.
