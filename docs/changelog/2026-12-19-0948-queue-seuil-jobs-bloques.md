# 2026-12-19 — Queue : un job long n'est plus rejoué pendant qu'il tourne (#1160)

`@boringnode/queue` 0.5 (driver base de données) ne rafraîchit jamais `queue_jobs.acquired_at` pendant l'exécution d'un job. Toutes les 30 s, chaque worker remettait en file tout job `active` acquis depuis plus de 30 s (défaut de `stalledThreshold`), **même en cours d'exécution** : un job de plus de 30 s (appel Mistral, import CSV, export, rapport mensuel, synchronisation de calendriers) s'exécutait une seconde fois, puis sa ligne était supprimée sans passer en échec, donc invisible sur `/admin/jobs`.

- **Configuration** (`config/queue.ts`) : `worker.stalledThreshold: '15m'`, `worker.stalledInterval: '1m'`. `maxStalledCount` reste à 1.
- **Contrepartie** : le job d'un worker réellement tombé (crash, kill au déploiement) n'est repris qu'après 15 minutes.
- **Hors périmètre** : la mise à jour vers `@adonisjs/queue` 0.8 / `@boringnode/queue` 0.10, qui renouvelle le bail des jobs en cours (heartbeat) mais modifie le schéma de `queue_jobs`.
- **Aucune route, aucun champ, aucune migration.** Pas d'entrée dans la base de connaissance du copilote (comportement interne).
- **Docs** : `docs/dev/hosting.md` (« Jobs « bloqués » : seuil de 15 minutes »).
- **Tests** : `tests/unit/config/queue_stalled_threshold.spec.ts` (seuil ≥ 10 min, intervalle de vérification sous le seuil, aucun job avec un `timeout` au-delà du seuil).
