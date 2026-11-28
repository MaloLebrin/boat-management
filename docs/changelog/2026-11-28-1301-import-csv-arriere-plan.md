# 2026-11-28 — Import CSV en arrière-plan au-delà de 500 lignes (#934)

L'import CSV (historique d'entretien et dépenses) s'exécutait toujours dans la
requête `POST /settings/import/confirm`, jusqu'à 2 000 lignes dans une seule
transaction. Le stub `ProcessBoatMaintenanceImport` avait été retiré (#862)
sans remplaçant.

- **Seuil.** `CSV_IMPORT_ASYNC_THRESHOLD = 500` (`shared/constants/csv_import.ts`) :
  au-delà, le `confirm` met l'import en file au lieu de l'exécuter, avec le
  flash « … lignes sont en cours d'import en arrière-plan ». En dessous, rien
  ne change.
- **Job.** Nouveau `ProcessCsvImport` (`app/jobs/process_csv_import.ts`), file
  **`imports`**, sans relance. Il joue le même `runImport()` que le chemin
  synchrone (transaction unique, rollback global), via
  `CsvImportQueueService` (`app/services/csv_import_queue_service.ts`). Aucun
  fichier n'est stocké : les lignes validées sont déjà dans
  `pending_imports.rows` depuis le `preview` (#774).
- **Base.** Migration `1899000000000_add_status_to_pending_imports` :
  colonnes `status` (`awaiting_confirmation` | `queued`, défaut
  `awaiting_confirmation`) et `queued_at` sur `pending_imports`.
- **Notification.** `import.completed` ou `import.failed` au demandeur, lien
  vers `/settings/import`. Le plan est revérifié au moment de l'exécution.
- **Pendant l'attente.** `/settings/import` reçoit `importInProgress` et
  affiche un encart à la place du formulaire ; `preview`, un second
  `confirm` et `cancel` sont refusés (`flash.csv.importInProgress`).
  Exception : `cancel` est accepté si l'attente est `queued` depuis plus d'une
  heure (`CSV_IMPORT_QUEUED_STALE_HOURS`, worker probablement arrêté).
- **Déploiement.** La file `imports` est ajoutée au service `worker` de
  `docker-compose.prod.yml` (`--queue=default,emails,media,exports,push,imports`) ;
  un déploiement PaaS doit l'ajouter à sa commande de worker
  (`docs/dev/hosting.md`).
- **Tests.** `tests/functional/settings/csv_import_background.spec.ts`
  (seuil, notification, refus pendant l'attente, sortie de secours, échecs
  avec rollback), `tests/integration/jobs/process_csv_import.spec.ts` (clé de
  déduplication), `tests/inertia/settings_import_tab.spec.ts` (encart).
