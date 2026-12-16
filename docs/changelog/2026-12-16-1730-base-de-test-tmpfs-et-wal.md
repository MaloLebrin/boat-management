# 2026-12-16 — Base de test : plus de « No space left on device » pendant la suite complète (#1116)

En local, `pnpm test` (~5 700 tests) échouait par centaines en cours de run, de façon
intermittente, sur `could not create file "base/16384/…": No space left on device`. Les
`TRUNCATE` de `truncateDb()` échouaient ensuite et des tests sans rapport cassaient en cascade.

- **Cause.** Depuis Postgres 18, l'image `postgres:18-alpine` range ses données dans
  `/var/lib/postgresql/18/docker` et déclare le volume `/var/lib/postgresql`. Le tmpfs du
  service `postgres_test`, monté sur `/var/lib/postgresql/data`, restait vide : les données
  partaient dans un volume anonyme sur le disque de la VM Docker (3,9 Go, partagé avec les
  autres volumes). La suite y écrivait ~750 Mo de WAL à chaque run, les milliers de `TRUNCATE`
  recréant les fichiers de relation.
- **Correctif.** `docker-compose.yml` : tmpfs monté sur `/var/lib/postgresql`, taille explicite
  de 2 Gio ; Postgres lancé en base jetable (`fsync=off`, `synchronous_commit=off`,
  `full_page_writes=off`, `wal_level=minimal`, `max_wal_senders=0`, `max_wal_size=128MB`,
  `min_wal_size=32MB`, `checkpoint_timeout=30s`).
- **CI.** Inchangée : les services Postgres des workflows (`test-backend-shards`,
  `backup-restore`, `test-e2e`) n'ont pas de tmpfs et écrivent sur le disque du runner, sans
  plafond comparable. Les shards backend ne lancent de plus qu'une partie de la suite.
- **Docs.** `docs/dev/testing.md` (section « Une base jetable, en mémoire ») : point de
  montage, réglages, mémoire minimale de la VM Docker (4 Gio).
- **Après le pull.** `pnpm test:db:down && pnpm test:db:up` pour recréer le conteneur. L'ancien
  volume anonyme (`docker inspect 3d-website-postgres-test` avant le `down`, entrée `Mounts`)
  peut ensuite être supprimé avec `docker volume rm <nom>` — pas `docker volume prune`, qui
  viderait aussi les volumes anonymes des autres projets.
