# 2026-12-09 — API publique v1 : corrections de revue (#873)

Suite de la première version de l'API publique, avant fusion.

- **Corbeille.** `GET /api/v1/reservations` servait les réservations d'un bateau à la corbeille, avec un nom de bateau vide, alors que le bateau lui-même répondait 404. Filtrées par `whereBoatAlive` (#1059).
- **Secret dans l'historique.** Le secret d'un jeton tout juste créé restait dans `history.state` et réapparaissait sur Précédent. `SettingsApiTab` le garde dans un état local et retire la prop de l'historique (`router.replaceProp`).
- **Curseur.** Un `?cursor=` illisible faisait repartir la pagination de la première page en silence. Il répond désormais `422 validation` (`ApiInvalidCursorError`).
- **Plafond et cohérence.** La création d'un jeton se fait dans une transaction, la ligne de l'organisation verrouillée : deux créations simultanées ne dépassent plus le plafond de 20, et le jeton, son créateur et l'audit sont écrits ensemble. La révocation et son audit aussi.
- **Dernière utilisation.** Un secret faux posé sur un identifiant valide mettait à jour `last_used_at`. La vérification n'écrit plus qu'après un hash juste et un jeton non expiré.
- **Hygiène.** Colonnes explicites sur toutes les lectures de l'API ; types `ApiTokenDbRow` et `VerifiedApiToken` déplacés dans `shared/types/public_api.ts`, DTO d'entretien typé `MaintenanceTaskRow` ; créateur inconnu traduit (`settings.api.unknownCreator`).
- **Tests.** Corbeille, curseur illisible, secret faux sans écriture, création concurrente au plafond, nettoyage de l'historique (Vitest).
