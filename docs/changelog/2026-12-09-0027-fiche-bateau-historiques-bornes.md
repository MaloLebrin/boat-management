# 2026-12-09 — Fiche bateau : historiques bornés et « Afficher plus ancien » (#1069)

Audit d'architecture A-12, suite de #1099 (réservations de la flotte) : quatre
historiques de la fiche bateau — journal de bord, entretien, carburant,
incidents — se chargeaient en entier dans leurs props différées, et leur
taille croissait avec l'âge du bateau.

- **Borne par défaut.** Chaque liste ne charge que ses lignes les plus
  récentes : 30 sorties, 50 interventions, 50 avitaillements, 30 incidents
  (`shared/constants/boat_history.ts`). Une borne en nombre de lignes plutôt
  qu'une fenêtre de dates : le rythme d'un bateau à l'autre varie trop, et une
  fenêtre viderait l'onglet — et la « dernière intervention » de l'Aperçu —
  d'un bateau peu actif.
- **Lignes toujours visibles.** La sortie en cours (carte « En navigation »,
  blocage d'une deuxième sortie) et tout incident non clos restent chargés
  même s'ils sont plus anciens que la page : la borne est une sous-requête
  `id IN (… LIMIT n)`, l'ordre d'affichage ne change pas.
- **Route.** `GET /boats/:id?navigationLogsLimit=…&maintenanceEventsLimit=…&fuelLogsLimit=…&incidentsLimit=…`.
  Une valeur absente, non entière ou inférieure à une page retombe sur la page
  par défaut ; plafond 2 000 lignes.
- **Props.** Nouvelles props différées `navigationLogsWindow`,
  `maintenanceEventsWindow`, `fuelLogsWindow`, `incidentsWindow` (types
  `shared/types/boat_history.ts`) dans le même groupe que leur liste :
  `limit`, `total`, `hasMore`, `nextLimit`, plus `totalLiters` (carburant) et
  `recentEventCount` / `recentPartCount` (entretien, 12 derniers mois). Liste
  et fenêtre partagent un seul chargement.
- **Services.** `listForBoat(…, { limit })` sur `NavigationLogService`,
  `BoatMaintenanceService`, `BoatFuelLogService` et `BoatIncidentService` ;
  nouveaux `countForBoat`, `summaryForBoat` (carburant) et
  `historySummaryForBoat` (entretien). Sans `limit`, rien ne change : l'export
  CSV, le PDF du carnet d'entretien et le portail propriétaire gardent
  l'historique complet. Le copilote n'appelle pas ces méthodes.
- **UI.** `BoatHistoryWindowBar.vue` en pied de liste des quatre onglets :
  « N sur M affichés » et bouton « Afficher plus ancien »
  (`router.reload({ only: [liste, fenêtre], data: { <liste>Limit } })`, via
  `use_boat_history_window.ts`). Les en-têtes (nombre de sorties,
  d'avitaillements, d'incidents, litres) et les compteurs 12 mois de
  l'Historique viennent désormais du serveur et portent sur tout l'historique.
  Libellés FR/EN `boats.show.historyWindow.*`.
- **États des lieux.** Rien à borner : rattachés à une réservation, au plus un
  check-out et un check-in (index unique).
- **Tests.** `tests/functional/boats/history_window.spec.ts` (page par défaut,
  borne élargie, borne invalide ou plafonnée, sortie en cours et incident
  ouvert anciens toujours chargés, compteurs d'entretien sur tout
  l'historique, nombre de requêtes identique avec 1 et 60 à 80 lignes par
  liste), `tests/unit/helpers/boat_history_window.spec.ts`,
  `tests/inertia/boat_history_window_bar.spec.ts`.
