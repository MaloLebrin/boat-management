# 2026-11-28 — Tableau de bord : un bateau en corbeille ne reste plus dans « À traiter » ni « Sorties en cours » (#1059)

Audit d'architecture A-02. Un bateau mis en corbeille restait visible sur le
tableau de bord, affiché `#<id>` avec des liens vers une fiche introuvable (404),
et faussait les compteurs.

- **Cause.** `BoatTrashService.trash()` ne pose que `boats.deleted_at` (voulu :
  la restauration retrouve l'historique). Les lectures du tableau de bord sur les
  tables enfants filtraient seulement sur `organization_id`, et le scope par
  défaut de `Boat` ne s'applique pas à ces requêtes : le `preload('boat')`
  revenait `null`.
- **Correctif.** Nouveau helper `whereBoatAlive(query, table)`
  (`app/models/mixins/live_boat.ts`) : `EXISTS` corrélé sur
  `boats.deleted_at IS NULL`, utilisable sur une requête de modèle ou sur
  `db.from(...)`. Appliqué aux lignes **et** aux agrégats :
  - `DashboardAttentionService` : incidents ouverts / en cours (fonctions
    fenêtre), documents à échéance (lignes + agrégat `boat_documents`), alertes
    d'instruments ouvertes ;
  - `DashboardFleetActivityService` : sorties en cours (`getActiveTrips`),
    sorties terminées du pouls (`getPulse`), et les sources sorties / incidents /
    pleins / documents du fil d'activité (`getRecentActivity`), qui avaient le
    même défaut.
- **`select('*')` retirés** de ces requêtes : colonnes explicites (incidents,
  documents, alertes, sorties en cours).
- **Vérifié sans changement** : les autres lectures du tableau de bord passent
  déjà par les bateaux vivants (`boatIds`, `whereHas('boat', … whereNull('deletedAt'))`) ;
  les factures ne sont pas rattachées à un bateau.
- **Tests.** Non-régression dans `tests/integration/services/dashboard_attention_service.spec.ts`
  (bateau seul en corbeille → 0 ligne et tous les compteurs à 0 ; un bateau
  vivant et un bateau en corbeille → seuls les éléments du vivant) et
  `tests/integration/services/dashboard_fleet_activity_service.spec.ts`
  (sorties en cours, pouls, fil d'activité).
- Aucune route, aucun champ, aucune migration.
