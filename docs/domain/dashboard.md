# Domaine — Dashboard

## Objectif fonctionnel

Dire ce qui se passe dans la flotte et ce qu'il faut traiter aujourd'hui (#832), plutôt qu'inventorier :

- **KPI « pulse »** : bateaux (N en mer · N en alerte), sorties terminées sur 30 jours (+ milles), tâches réalisées sur 30 jours, incidents ouverts (+ en cours)
- **« À traiter »** : une liste mixte priorisée — maintenance urgente, incidents ouverts, documents expirés ou à échéance, factures impayées
- **« En mer maintenant »** : sorties en cours + état de flotte (en mer / au port / moteurs en maintenance)
- **« Prochains départs et retours »** (module Location) : réservations à 7 jours
- **« Activité récente »** (prop différée) : les 8 derniers événements de la flotte
- **« Dépenses »** (prop différée, admins) : total de l'organisation depuis le 1er janvier par poste, comparé à la même période N-1
- tableau « Vos bateaux » (table dès `lg`, cartes en dessous), assistant IA (avec la date de la dernière analyse), ports (plans avec `canManagePorts`, #604)
- **« Tâches planifiées »** (prop différée) : tâches ouvertes datées des 30 prochains jours
- **« Notifications »** : dernières notifications non lues (prop partagée `notifications`, aucune requête dédiée)
- **Personnalisation par utilisateur** : chaque widget peut être masqué, et réordonné dans sa colonne ; la disposition ci-dessus est le défaut
- **Widgets de la galerie** (masqués par défaut, à ajouter via « Personnaliser » → « Ajouter un widget », tous en prop différée) : **« Conformité sécurité »** (rapport Division 240 par bateau, les pires écarts d'abord), **« Carburant »** (pleins des 30 derniers jours vs 30 précédents), **« Pièces manquantes »** (pièces moteur sous seuil ou à remplacer, toute la flotte), **« Facturation »** (module CRM/Facturation : encours, impayées, encaissé ce mois, devis), **« Occupation location »** (module Location : taux d'occupation confirmé sur 30 jours, options, CA)

## Structure de l'écran

Deux colonnes `2fr / 1fr` à partir de `xl`, tout empilé en dessous dans cet ordre :

1. En-tête : titre, date du jour (calculée côté client), menu « + Créer »
2. KPI : 4 cartes, 2 par ligne sous `lg`, 4 à partir de `lg`
3. Colonne principale : À traiter → En mer (+ Prochains départs côte à côte dès `md`) → Activité récente → Vos bateaux
4. Colonne latérale : Assistant IA → Dépenses (admins) → Ports → Tâches planifiées → Notifications → _(galerie, masqués : Conformité sécurité → Carburant → Pièces manquantes → Facturation → Occupation location → Marge du mois → Certifications à renouveler)_

C'est l'ordre **par défaut** (`DEFAULT_DASHBOARD_ORDER`) ; la page rend en réalité `layout.order[zone]` moins `layout.hidden` (voir « Personnalisation »).

## Personnalisation

Référence : `shared/constants/dashboard_widgets.ts`, `shared/helpers/dashboard_layout.ts`, `app/services/dashboard_layout_service.ts`, `inertia/composables/use_dashboard_layout.ts`.

- **Registre** : 18 widgets, chacun avec une zone (`top` = KPI, masquable mais jamais réordonnable ; `main` ; `side`), une taille (`full` / `half`) et, pour les sept widgets de la galerie, `defaultHidden: true` (`DEFAULT_HIDDEN_WIDGETS`). Deux `half` **consécutifs** et visibles (« En mer », « Prochains départs ») se partagent une ligne dès `md` (`groupDashboardWidgets`) ; un `half` isolé prend toute la largeur.
- **Stockage** : `users.dashboard_layout` (jsonb nullable) — `{ version: 1, order: { main, side }, hidden }`. `null` = défaut. `hidden` est explicite : un widget livré après la personnalisation apparaît à sa position par défaut.
- **Disponibilité** (`DashboardLayoutService.availabilityFor`) : `spend` = rôle admin ; `upcoming_reservations` et `charter_occupancy` = module Location **et** `boats.view` ; `ports` = `QuotaService.canManagePorts` (plan + profil, #604) ; `invoicing` = module CRM/Facturation **et** `invoices.view` (la même valeur alimente `canViewInvoices` de « À traiter ») ; `fleet_margin` (« Marge du mois », #887) = module Location **et** `boats.view` **et** plan `canViewReports` **et** `reports.view` (admin) — il lit le mois civil par `FleetReportingService.getMonthMarginForUser`, le service de `/reports` ; `crew_certifications` (« Certifications à renouveler », #882) = `crew.create`, la garde de `/crew` — certifications échues ou à 60 jours par `CrewService.getDashboardCertifications` ; le reste toujours. Un widget indisponible est retiré de la disposition servie **et** du blob stocké.
- **Résolution** (`resolveDashboardLayout`) : défaut filtré par disponibilité, les widgets `defaultHidden` dans `hidden` ; si une disposition est stockée, on garde son ordre (ids connus, de la bonne zone, disponibles) et on réinsère chaque widget manquant juste après son voisin précédent du défaut — un widget `defaultHidden` absent de l'ordre stocké (livré après la personnalisation) est **ajouté à `hidden`**, les autres apparaissent. Dès le premier `PUT`, le blob porte explicitement tous les masqués. La même fonction sert au contrôleur (ne calculer que le visible) et à la page.
- **Prop `layout`** (`ResolvedDashboardLayout`) : `order` par zone (masqués inclus, pour la modale), `hidden`, `isCustomized`.
- **Routes** : `PUT /dashboard/layout` (`{ order: { main, side }, hidden }`, ids du registre, `distinct`) et `DELETE /dashboard/layout` (retour au défaut) → `redirect().back()` + flash.
- **Mode édition en place** (façon iOS, `useDashboardLayout`) : « Personnaliser » encadre chaque widget visible (`DashboardWidgetFrame`) — contenu **inerte** (`inert`, plus aucun lien ni bouton actif, oscillation discrète), badge « − » pour retirer, flèches ▲▼ pour déplacer dans la colonne (KPI : retrait seulement). La toolbar remplace l'en-tête d'actions : « + Ajouter un widget » (galerie des widgets retirés, par zone), « Réinitialiser », « Annuler » / `Échap`, « Terminé ». Le brouillon s'applique à l'écran immédiatement ; « Terminé » envoie **un** `PUT` s'il y a un changement, puis la page se recharge. Un widget réajouté dont la donnée a été omise côté serveur affiche un tenant-lieu jusqu'à l'enregistrement.
- **Widgets masqués** : leurs données ne sont ni calculées ni envoyées (`upcomingReservations`, `aiFleetAnalysis`, defers `spend`, `activity`, `plannedTasks`, `safetyCompliance`, `fuel`, `lowStock`, `invoicing`, `charterOccupancy`). Les props partagées par plusieurs blocs (`boats`, `attention`, `fleetStatus`…) restent toujours envoyées. Les cinq widgets de la galerie étant masqués par défaut, une page non personnalisée ne coûte aucune requête de plus qu'avant.
- **Chevauchement assumé** : une tâche due sous 14 jours apparaît dans « À traiter » **et** dans « Tâches planifiées » (horizon 30 jours) — la seconde carte est une vue calendaire, pas une alerte.

## Entrée (routing)

Référence : `app/controllers/home_controller.ts`.

- `boat_owner` → `/owner/boats` ; `mechanic` → `dashboard/mechanic` ; sinon la page `dashboard`
- Les widgets gardés sont **omis côté serveur** (pas `null`) : `upcomingReservations` sans module Location, `spend` hors rôle admin. Le front distingue « pas autorisé » (`canViewSpend === false`, prop absente) de « en cours de chargement » (prop différée `undefined`).

## Données renvoyées à la page

Services :

- `app/services/dashboard_service.ts` — `boats`, `boatIds`, `stats` (+ `deltas`), `urgentMaintenance` (lignes plafonnées à `urgentLimit` = 10, entrée interne du service « À traiter »), `ports`, `portStats`
- `app/services/dashboard_attention_service.ts` — `attention` (`items`, `counts`, `canViewInvoices`)
- `app/services/dashboard_fleet_activity_service.ts` — `activeTrips`, `fleetStatus`, `pulse`, `activity` (différé)
- `app/services/boat_reservation_service.ts#listUpcomingForOrg` — `upcomingReservations`
- `app/services/budget_service.ts#getOrgSpendSummary` — `spend` (différé, admins)
- `app/services/dashboard_service.ts#getPlannedTasks` — `plannedTasks` (différé, groupe `plannedTasks`)
- `app/services/dashboard_layout_service.ts` — `layout` (disposition résolue, disponibilité des widgets)
- `app/services/dashboard_service.ts#getSafetyCompliance` — `safetyCompliance` (différé, galerie) : une requête bateaux + inventaire de sécurité, rapport `BoatSafetyComplianceService.forBoat` par bateau (calcul pur)
- `app/services/dashboard_fleet_activity_service.ts#getFuelSummary` — `fuel` (différé, galerie) : trois agrégats sur `boat_fuel_logs`
- `app/services/boat_engine_part_service.ts#listAlertsForBoats` — `lowStock` (différé, galerie) : une requête `boat_engine_parts ⋈ boat_engines`, compteurs par fonctions fenêtre
- `app/services/invoice_service.ts#getDashboardSummary` — `invoicing` (différé, galerie, module CRM/Facturation) : un agrégat conditionnel sur `invoices`
- `app/services/boat_reservation_service.ts#getOccupancyForOrg` — `charterOccupancy` (différé, galerie, module Location) : réservations chevauchant la fenêtre, jours-bateau bornés en mémoire

Autres props : `aiFleetAnalysis`, `aiFleetAnalysisAt`, `portOptions`, `canCreate*`, `taskEquipment?` (optionnelle), `canAddBoat`, `boatQuota`, `canViewSpend`. Types dans `shared/types/dashboard.ts` et `shared/types/dashboard_layout.ts`, constantes (plafonds, fenêtres) dans `shared/constants/dashboard.ts` et `shared/constants/dashboard_widgets.ts`.

## Règles « À traiter »

- Sévérité `danger` : tâche en retard, document expiré, facture impayée ; `warning` : tâche bientôt due ou en heures moteur, incident ouvert ou en cours, document à moins de `BOAT_DOCUMENT_EXPIRY_WARNING_DAYS` (30) jours.
- Tri : sévérité puis date croissante (le plus en retard / le plus ancien d'abord), tâches en heures en dernier ; `ATTENTION_DISPLAY_CAP` (6) lignes affichées, compteurs par type **exacts** (fonction fenêtre `count(*) over()` pour incidents et factures, agrégat conditionnel pour les documents).
- Facture impayée = statut `overdue` **ou** envoyée avec échéance dépassée (le job qui bascule le statut ne passe qu'une fois par jour). Seulement si le module CRM est actif **et** `invoices.view`.
- Liens : tâche → `/planning?task=<id>`, incident → `/boats/:boatId/incidents/:id`, document → `/boats/:boatId?tab=documents`, facture → `/invoices?status=overdue`.

## Bateau en corbeille (#1059)

La corbeille ne pose que `boats.deleted_at` : incidents, documents, alertes et sorties du bateau restent en base pour la restauration. Toute lecture du tableau de bord sur une table enfant filtrée par `organization_id` doit donc aussi exclure le bateau en corbeille, **lignes et agrégats compris** (fonctions fenêtre, `count`). Helper : `whereBoatAlive(query, '<table>')` (`app/models/mixins/live_boat.ts`), un `EXISTS` corrélé sur `boats.deleted_at IS NULL` qui s'utilise sur une requête de modèle comme sur `db.from(...)`. Il couvre « À traiter » (incidents, documents + leur agrégat, alertes d'instruments), « Sorties en cours », le compteur de sorties terminées du pouls et le fil d'activité. Les lectures déjà bornées à `boatIds` (bateaux vivants) n'en ont pas besoin ; les factures ne sont pas rattachées à un bateau.

## Règles « urgent maintenance »

Référence : `DashboardService.getForUser()`.

- user sans `organizationId` → tout vide
- tasks `status=open` des bateaux de l'org ; datées : `dueAt <= now + urgentWithinDays` (14) ; en heures : `dueEngineHours - currentEngineHours <= urgentWithinEngineHours` (10), heure courante = `engine.hours` sinon `max(done_engine_hours)`
- **comptage exact** : toutes les tâches candidates sont lues (plus de `limit`), `stats.urgentMaintenance` / `deltas.overdueCount` / `boatsInAlert` comptent tout, seules les lignes renvoyées sont plafonnées à `urgentLimit`
- « en retard » = échéance datée strictement avant le jour courant : `isDueDateOverdue(dueAt, today)` (`shared/helpers/maintenance.ts`), même règle côté service et côté page

## Fenêtres et plafonds

| Bloc                 | Fenêtre                                                                                                           | Plafond                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| KPI sorties / tâches | `PULSE_WINDOW_DAYS` = 30 j glissants                                                                              | —                                                                                                          |
| À traiter            | maintenance 14 j / 10 h, documents 30 j                                                                           | 6 lignes, `ATTENTION_FETCH_PER_KIND` = 6 par type                                                          |
| En mer               | sorties `in_progress` (une par bateau, index partiel unique)                                                      | `ACTIVE_TRIPS_DISPLAY_CAP` = 5                                                                             |
| Prochains départs    | `UPCOMING_RESERVATIONS_DAYS` = 7 j                                                                                | `UPCOMING_RESERVATIONS_CAP` = 5                                                                            |
| Activité récente     | —                                                                                                                 | `ACTIVITY_DISPLAY_CAP` = 8 (5 requêtes bornées, fusion mémoire)                                            |
| Dépenses             | mois 1..courant, N et N-1                                                                                         | ~18 agrégats, différé                                                                                      |
| Tâches planifiées    | `PLANNED_TASKS_DAYS` = 30 j (ouvertes, datées, non en retard)                                                     | `PLANNED_TASKS_CAP` = 5, total exact (fonction fenêtre), différé                                           |
| Notifications        | —                                                                                                                 | 5 dernières non lues (prop partagée `notifications`)                                                       |
| Conformité sécurité  | échéances à 30 j (corpus Division 240, `DUE_SOON_WINDOW_DAYS`)                                                    | `SAFETY_COMPLIANCE_CAP` = 5 bateaux avec écart, pires d'abord ; compteurs flotte exacts ; différé, galerie |
| Carburant            | `FUEL_WINDOW_DAYS` = 30 j glissants, vs les 30 j précédents                                                       | 3 agrégats ; prix moyen sur les seuls pleins chiffrés ; différé, galerie                                   |
| Pièces manquantes    | —                                                                                                                 | `LOW_STOCK_CAP` = 5, total et compteurs exacts (fonctions fenêtre) ; différé, galerie                      |
| Facturation          | encaissé depuis le 1er du mois ; impayée = `overdue` ou `sent` échue                                              | 1 agrégat conditionnel ; différé, galerie, module CRM/Facturation                                          |
| Occupation location  | `CHARTER_OCCUPANCY_DAYS` = 30 j ; taux sur les confirmées bornées à la fenêtre ; CA sur les départs de la fenêtre | — ; différé, galerie, module Location                                                                      |

## Index

Migration `1861000000000_add_dashboard_indexes.ts` : `navigation_logs(organization_id, status)`, `boat_incidents(organization_id, status)`, `boat_documents(organization_id, expires_at)`, `boat_maintenance_tasks(boat_id, status)`.
