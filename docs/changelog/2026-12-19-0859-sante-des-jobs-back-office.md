# 2026-12-19 — Back-office : santé des jobs (#1159)

Lot B de l'épopée #1154. Jusqu'ici, rien ne montrait si les tâches planifiées de `start/scheduler.ts` tournaient encore, ni si un job avait échoué. Les échecs définitifs n'étaient même pas gardés : sans `removeOnFail`, `@boringnode/queue` supprime la ligne dès l'échec.

- **Rétention des échecs.** `config/queue.ts` pose `defaultJobOptions.removeOnFail = { age: '14d', count: 1000 }` (`QUEUE_FAILED_JOB_RETENTION_DAYS` et `QUEUE_FAILED_JOB_RETENTION_COUNT`, dans `shared/constants/data_retention.ts`). Le plafond de 1 000 s'applique à chaque file. Les jobs aboutis restent supprimés. La queue n'élague les vieux échecs qu'au prochain échec de la même file : le job `PurgeFailedQueueJobs` (`daily-purge-failed-queue-jobs`, 01:25, `QueueHistoryService.purgeExpiredFailures`) supprime chaque nuit les échecs de plus de 14 jours, le `payload` pouvant porter des données personnelles.
- **Écran `GET /admin/jobs`** (`AdminJobsController.index`, `AdminJobService`), en lecture seule derrière `platformAdmin`. Il lit directement `queue_jobs` et `queue_schedules` et contient quatre blocs :
  - **Tâches planifiées.** Une ligne par schedule non annulée : identifiant, job, cron et fuseau, dernier passage, prochain passage, nombre de passages, échecs du job sur 24 h. Une pastille « En retard » s'affiche quand le prochain passage est dépassé de plus de 15 min. C'est un worker qui réclame les tâches dues, donc ce retard signifie qu'aucun ne tourne ; une alerte le dit en tête du bloc.
  - **Files.** Les jobs par file et par statut (en attente, différés, en cours, en échec). L'âge du plus ancien job en attente est déduit de `score`, qui vaut `priorité × 1e13 + horodatage`. Une pastille « Engorgée » apparaît au-delà de 15 min.
  - **Jobs bloqués.** Les jobs `active` dont la prise en charge date de plus de 15 min, les plus anciens d'abord (20 au plus). Un worker actif remet ces jobs en file au bout de 30 s : un job qui reste là signale qu'aucun worker ne tourne. Un job remis en file plus de `maxStalledCount` fois est supprimé par la queue, sans passer en échec.
  - **Jobs en échec.** Liste paginée par 25, les plus récents d'abord. Elle se filtre par file et par nom de job ; les valeurs proposées sont celles présentes parmi les échecs. Le message d'erreur est ramené à une ligne et tronqué à 300 caractères.
- **Payload jamais exposé.** Le nom et les tentatives sont extraits du JSON `data` en SQL. Le payload n'est jamais lu, alors qu'il peut porter le destinataire et le corps d'un e-mail.
- **Tableau de bord.** Une tuile « Jobs en échec (24 h) » affiche le nombre de tâches en retard en sous-titre et passe en alerte dès un échec ou un retard. Elle ouvre `/admin/jobs`.
- **Navigation.** Une entrée « Jobs » est ajoutée à `AdminShell`, après « IA ».
- **Hors périmètre** (second temps) : relancer ou supprimer un échec, mettre une tâche en pause, alertes.
- **Tests** :
  - unitaires `tests/unit/helpers/queue_health.spec.ts` ;
  - intégration `tests/integration/jobs/purge_failed_queue_jobs.spec.ts` : purge des échecs au-delà de 14 jours, jobs en attente et échecs récents intacts ;
  - fonctionnels `tests/functional/admin/jobs.spec.ts` : accès 404, tâches, files, jobs bloqués, échecs, filtres, pagination, payload absent des props, tuile ;
  - Vitest `tests/inertia/admin_jobs.spec.ts` et `admin_back_office.spec.ts`.
