# 2026-12-17 — Base de dev : volume nommé monté sur `/var/lib/postgresql` (#1119)

- **Constat.** Le service `postgres` de `docker-compose.yml` montait son volume nommé sur
  `/var/lib/postgresql/data`, alors que Postgres 18 range ses données dans
  `/var/lib/postgresql/18/docker` et déclare le volume `/var/lib/postgresql`. Chaque
  recréation du conteneur ajoutait donc un volume anonyme sur `/var/lib/postgresql`.
- **Pas de perte de données.** Contrairement à ce que craignait l'issue, les données étaient
  bien dans le volume nommé. L'image contient un lien `data -> .` : Docker l'a suivi et a
  monté le volume nommé sur `/var/lib/postgresql`, par-dessus le volume anonyme, qui restait
  vide. Les deux chemins menaient au même fichier `PG_VERSION` (même inode). Le montage ne
  tenait toutefois qu'à ce lien de l'image.
- **Correctif.** Le volume nommé est monté directement sur `/var/lib/postgresql`, comme en
  production (`docker-compose.prod.yml`, voir `docs/dev/hosting.md`). Son contenu ne change
  pas : aucune migration de données n'est nécessaire.
- **Docs.** `docs/dev/setup.md` : emplacement des données de dev et ce qui les efface.
- **Après le pull.** `docker compose up -d postgres` recrée le conteneur avec le nouveau
  montage, sans perte. L'ancien volume anonyme vide (`docker inspect 3d-website-postgres`
  avant la recréation, entrée `Mounts`) peut être supprimé avec `docker volume rm <nom>`, pas
  `docker volume prune`, qui viderait aussi les volumes anonymes des autres projets.
