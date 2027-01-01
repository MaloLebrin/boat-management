# Runbook d'exploitation — sauvegardes, restauration et mise en production

Issue #847. La base PostgreSQL est le seul exemplaire de la donnée métier :
carnets d'entretien, historique, réservations, factures, journal d'audit, et les
`cloudinary_public_id` qui relient chaque média à son fichier. Les suppressions
sont physiques et en cascade (pas de soft delete) : une erreur de manipulation,
une migration ratée ou un disque perdu ne se rattrapent que par une sauvegarde.

## 1. Objectifs

| Indicateur | Cible                                                                      |
| ---------- | -------------------------------------------------------------------------- |
| **RPO**    | 24 h au plus : un dump quotidien, plus un dump manuel avant un déploiement |
| **RTO**    | 1 h pour restaurer la base de production depuis le dernier dump            |
| Rétention  | 7 dumps quotidiens, 4 hebdomadaires, 6 mensuels                            |
| Hors site  | Une copie de chaque dump sur un stockage distinct de la machine            |
| Test       | Une restauration vérifiée par trimestre, et à chaque PR en CI              |

## 2. Self-host : le service `backup`

`docker-compose.prod.yml` embarque un service `backup`
(`prodrigestivill/postgres-backup-local:18-alpine`). Il démarre après le
`migrator` et fait :

- **un dump au démarrage**, puis un dump par jour (`SCHEDULE`, `@daily` par
  défaut, fuseau `BACKUP_TZ`, UTC par défaut) ;
- des dumps **SQL gzippés** (`pg_dump -Z6 --no-owner --no-privileges`) : ils se
  restaurent sous n'importe quel rôle, avec les seuls `psql` et `gzip` ;
- une rotation dans le volume `pg_backups` :

  ```
  /backups/last/<base>-AAAAMMJJ-HHMMSS.sql.gz   tous les dumps des dernières 24 h
  /backups/daily/<base>-AAAAMMJJ.sql.gz         7 jours
  /backups/weekly/<base>-AAAASS.sql.gz          4 semaines
  /backups/monthly/<base>-AAAAMM.sql.gz         6 mois
  /backups/*/<base>-latest.sql.gz               lien vers le plus récent
  ```

### Détection des échecs

Le hook `docker/backup/hooks/10-verify-dump` s'exécute après chaque dump. Il
fait échouer la sauvegarde si le fichier :

- manque ;
- pèse moins de 1 Ko ;
- est une archive gzip corrompue ;
- n'a pas le marqueur de fin de `pg_dump` (dump tronqué).

Un échec laisse une ligne `[backup] ERREUR : …` dans les logs du conteneur.

```bash
docker compose -f docker-compose.prod.yml logs --since 48h backup | grep -E "ERREUR|OK :"
```

Pour être alerté plutôt que de lire les logs, décommentez `WEBHOOK_ERROR_URL`
dans le service `backup` et donnez-lui une URL, par exemple un check
healthchecks.io, un webhook Slack ou ntfy. L'image lui envoie un POST à chaque
échec. **Ne laissez pas la variable vide** : le hook webhook de l'image
échouerait alors à chaque sauvegarde. Quand le suivi d'erreurs existera
(#848), c'est là qu'il faudra brancher cette alerte.

### Copie hors machine — obligatoire

Le volume `pg_backups` est sur le même disque que `pg_data` : une perte de
machine emporte la base **et** ses sauvegardes. Une copie hors site fait
partie du déploiement, ce n'est pas une option. Par exemple avec
[rclone](https://rclone.org), configuré une fois (`rclone config`) vers S3,
Backblaze B2 ou un autre fournisseur, et une ligne de crontab sur l'hôte :

```cron
# Tous les jours à 03:30, après le dump de minuit UTC
30 3 * * * docker run --rm -v boat-management_pg_backups:/backups:ro -v /root/.config/rclone:/config/rclone rclone/rclone sync /backups remote:fleetai-backups --exclude "last/**" >> /var/log/fleetai-backup-sync.log 2>&1
```

Le nom du volume est préfixé du nom du projet Compose, qui est par défaut le
dossier du clone : vérifiez-le avec `docker volume ls | grep pg_backups`.
Activez la rétention ou le versioning côté bucket, et donnez au jeton rclone un
droit d'écriture sans suppression si le fournisseur le permet : une machine
compromise ne doit pas pouvoir effacer ses propres sauvegardes.

### Dump manuel avant un déploiement

Une migration destructrice se rattrape plus vite avec un dump d'avant le
déploiement qu'avec celui de la nuit. `deploy.sh` (§ 7) le fait de lui-même
avant chaque mise en production ; à la main :

```bash
docker compose -f docker-compose.prod.yml exec backup /backup.sh
```

## 3. PaaS : sauvegardes managées

Sur un PaaS, la base est managée par la plateforme et ce service n'existe pas.
Activez les sauvegardes du fournisseur et **vérifiez la rétention réelle**,
qui peut être courte :

- **Fly.io**, **Railway**, **Neon**… : les offres, la rétention par défaut et
  la restauration à un instant donné (PITR) varient selon le fournisseur et le
  plan. Elles changent aussi dans le temps. Vérifiez dans la console de la
  plateforme que les sauvegardes sont **activées**, notez leur **rétention**,
  et reportez-les dans le tableau du § 1. Une fenêtre de quelques heures ne
  couvre pas une erreur découverte le lundi matin.

Dans tous les cas, le test trimestriel du § 5 s'applique aussi : pour exporter
un dump depuis la plateforme, lancez `pg_dump` sur l'URL de la base, puis
exécutez `scripts/db_restore.sh --check`.

## 4. Restaurer

`scripts/db_restore.sh` est monté dans le conteneur `backup` sous le nom
`db_restore`. Il prend un `.sql.gz` (format du service), un `.sql` ou un
`.dump` (`pg_dump -Fc`), vérifie l'archive et le marqueur de fin, puis restaure
en **une seule transaction** avec `ON_ERROR_STOP`. Une erreur à mi-chemin
laisse la base cible vide, pas à moitié remplie. Il vérifie ensuite que la
table des migrations `adonis_schema` est présente et non vide.

### Restaurer la production

1. **Couper les écritures** :

   ```bash
   docker compose -f docker-compose.prod.yml stop web worker worker-ai worker-ai-batch
   ```

2. **Garder la base actuelle de côté** en la renommant plutôt qu'en la
   supprimant : si la restauration échoue, on peut revenir en arrière.

   ```bash
   docker compose -f docker-compose.prod.yml exec postgres \
     psql -U "$DB_USER" -d postgres -c "ALTER DATABASE \"$DB_DATABASE\" RENAME TO \"${DB_DATABASE}_avant_restauration\""
   ```

   Les variables sont celles du `.env`. Chargez-le d'abord (`set -a; . ./.env; set +a`)
   ou remplacez-les à la main.

3. **Restaurer**. Le script crée la base si elle n'existe pas, et **refuse**
   une base qui contient déjà des tables :

   ```bash
   docker compose -f docker-compose.prod.yml exec backup \
     db_restore /backups/daily/<base>-AAAAMMJJ.sql.gz "$DB_DATABASE"
   ```

4. **Vérifier l'alignement avec le code**. Toutes les migrations doivent être
   `completed`. Une migration `pending` signale un dump plus ancien que l'image
   déployée, et le `migrator` l'appliquera au redémarrage.

   ```bash
   docker compose -f docker-compose.prod.yml run --rm migrator node ace migration:status
   ```

5. **Redémarrer**, contrôler `/up`, puis supprimer
   `<base>_avant_restauration` une fois la production validée :

   ```bash
   docker compose -f docker-compose.prod.yml up -d
   curl -f https://<domaine>/up
   ```

Les médias sont sur Cloudinary, hors du dump. Un média envoyé après le dump
restauré existe encore sur Cloudinary, mais plus aucune ligne en base n'y
renvoie. La réconciliation des orphelins de #859 le signale.

### Restaurer depuis la copie hors site

Rapatriez le fichier dans le volume, puis reprenez au § 4 :

```bash
docker run --rm -v boat-management_pg_backups:/backups -v /root/.config/rclone:/config/rclone \
  rclone/rclone copy remote:fleetai-backups/daily/<base>-AAAAMMJJ.sql.gz /backups/restore/
```

## 5. Test de restauration — chaque trimestre

Une sauvegarde jamais restaurée n'est pas une sauvegarde. Le mode `--check`
restaure dans une base jetable, vérifie, puis la supprime, sans toucher à la
production :

```bash
docker compose -f docker-compose.prod.yml exec backup db_restore --check /backups/last/<base>-latest.sql.gz
# [db_restore] OK — 80 tables, 168 migrations, dernière : database/migrations/…
# [db_restore] Test de restauration réussi. La base jetable « restore_check_… » est supprimée.
```

Chaque trimestre, lancez ce contrôle sur un dump **rapatrié depuis la copie
hors site** : c'est elle qui compte le jour où la machine est perdue. Notez
aussi la durée de l'opération : c'est votre RTO réel.

Le job CI `backup-restore` (`.github/workflows/ci.yml`) rejoue la même chaîne
à chaque PR, sur le schéma complet des migrations :

1. dump avec l'image et le hook du service ;
2. `db_restore --check` ;
3. rejet d'un dump tronqué.

Une montée de version de l'image, de PostgreSQL ou du script qui casserait la
restauration échoue donc en CI, et non le jour de l'incident.

## 6. Mettre le site en maintenance

Avant une migration longue ou le temps d'un incident Postgres, les humains
doivent voir « nous revenons dans quelques minutes », pas une 500 générique.
La procédure est dans [`docs/dev/hosting.md`](hosting.md) § 7. En bref :

```bash
docker compose -f docker-compose.prod.yml exec web touch tmp/maintenance
```

La page est un 503 statique (`Retry-After: 300`). **`/up` continue de
répondre** : un orchestrateur qui recycle les instances maladives ne doit pas
tuer le process pendant que vous migrez. Quand la base est vraiment injoignable,
`/up` passe tout seul à 503 — c'est le signal pour la plateforme, distinct de
la page montrée aux visiteurs.

Pour rouvrir :

```bash
docker compose -f docker-compose.prod.yml exec web rm -f tmp/maintenance
```

La variable `MAINTENANCE_MODE=true` fait la même chose, mais seulement après
un redémarrage du process web.

## 7. Mise en production par tag et retour arrière (#1110)

Un push sur `main` dont la CI passe publie l'image
`ghcr.io/malolebrin/boat-management:<sha>` (job `build-push` de
`.github/workflows/docker.yml`), **sans la mettre en ligne**. La mise en
production se déclenche en poussant un tag `v*` sur un commit de `main`, avec
`scripts/release.mjs` :

```bash
pnpm release fix               # v1.4.0 → v1.4.1 (ou patch)
pnpm release feat              # v1.4.0 → v1.5.0 (ou minor)
pnpm release major             # v1.4.0 → v2.0.0
pnpm release 1.6.0             # un numéro précis
pnpm release fix --commit <sha>  # un autre commit de main que le dernier
pnpm release fix --dry-run     # affiche la version et les notes, ne crée rien
```

Le script se lance depuis n'importe quelle branche : il ne tague que des commits
déjà sur `origin/main` et signale les commits locaux qui ne partent pas. Il
calcule la version depuis le dernier tag `vX.Y.Z` présent **sur `origin`** (les
tags locaux et les pré-versions comme `v1.2.3-rc.1` sont ignorés ; v0.0.0 s'il
n'y en a aucun), refuse s'il n'y a aucun commit depuis, et affiche un aperçu des
notes de la Release avant de demander confirmation (`--yes` pour la sauter). Il
pousse ensuite le tag annoté, puis crée la Release GitHub (`gh` connecté requis).
Si le push échoue, le tag local est retiré. Si la Release échoue, le tag est déjà
poussé : le script affiche la commande à relancer.

`scripts/release.mjs` et `scripts/release_notes.mjs` sont **communs à plusieurs
dépôts** : ils ne contiennent rien de propre à celui-ci. Les réglages (langue des
notes, workflow à suivre, effet du tag, contrôles) sont dans
`scripts/release_config.mjs`.

Les notes viennent de `scripts/release_notes.mjs` (#1137), pas de
`--generate-notes` : les PR n'ont pas de labels, on classe donc les commits
squashés de `main` d'après leur préfixe `type(scope) : titre`.

| Section       | Contenu                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| ✨ Nouveautés | `feat`                                                                                                                                  |
| 🐛 Correctifs | `fix`                                                                                                                                   |
| 🔧 Technique  | `build`, `chore`, `ci`, `docs`, `refactor`, `style`, `test`, et tout commit de scope `ci`, `deploy`, `deps`, `docker`, `e2e`, `test(s)` |
| Autres        | le reste (`perf`, sujet hors convention)                                                                                                |
| 📚 Détails    | une ligne par fiche `docs/changelog/*.md` ajoutée depuis le tag précédent, liée au fichier au nouveau tag                               |

Les commits sont listés dans l'ordre chronologique, suivis d'un lien de
comparaison entre les deux tags. L'URL des liens est lue par
`gh repo view` (jamais déduite d'`origin`, qui peut contenir un jeton). Aperçu
sans rien publier : `node scripts/release_notes.mjs v0.1.1 v0.1.2` (URL
déduite d'`origin`, identifiants retirés). Repli sans le script :
`git tag -a v1.4.1 -m v1.4.1 origin/main && git push origin v1.4.1`.

Le job `deploy` attend que l'image `:<sha>` du commit taggé soit publiée (30 min
au plus : on peut tagger juste après un merge), puis la met en ligne sur le VPS.
Un tag posé sur un commit sans image (hors `main`, CI rouge) échoue sans rien
déployer ; un refus d'accès de ghcr.io échoue tout de suite, avec l'erreur du
registre. Aucun port ouvert en plus : le VPS n'expose pas SSH sur Internet, le
runner passe par le tailnet.

```
GitHub Actions ──(tailnet, tag:ci, tcp:22 seulement)──▶ VPS
  ssh deploy@VPS <sha>  ──ForceCommand──▶  sudo /opt/stacks/fleetai/deploy.sh <sha>
```

### Ce que fait `deploy.sh <sha>`

Source : [`scripts/deploy.sh`](../../scripts/deploy.sh). Dans l'ordre, chaque
étape en échec arrête tout avec un code non nul, donc fait échouer le job :

1. **Valide le SHA** (40 caractères hexadécimaux, rien d'autre) et prend un
   verrou : jamais deux déploiements simultanés, CI ou manuel.
2. **Récupère les fichiers de la stack au même SHA** par l'API GitHub (avec le
   token de `.github_token`, étape 2 quater ci-dessous, si le dépôt est privé),
   dans un dossier temporaire : `docker-compose.prod.yml`, `Caddyfile`,
   `docker/backup/hooks/10-verify-dump`, `scripts/db_restore.sh`. Une
   modification du compose arrive donc en production avec l'image qui va avec.
3. **Tire l'image** `IMAGE_TAG=<sha>` avec ce compose temporaire : un tag
   absent du registre s'arrête ici, sans avoir touché ni aux fichiers en place
   ni à la version en service.
4. **Remplace les fichiers de la stack** (les versions en place sont gardées
   de côté). Ils sont **écrasés** : une personnalisation locale va dans `.env`,
   jamais dans le compose.
5. **Fait un dump** de la base (`backup` → `/backup.sh`) si le service tourne.
   Un dump en échec annule le déploiement et remet les anciens fichiers.
6. **Arrête les workers** en service (`worker`, `worker-ai`,
   `worker-ai-batch`) avant les migrations (#1165) : une migration du stockage
   de la queue ne tourne jamais sous les workers de la version précédente.
   `docker compose stop` laisse aux jobs en cours leur `stop_grace_period`
   (2 min).
7. **Relance la stack** (`docker compose up -d --remove-orphans`) : le
   `migrator` passe en premier ; s'il échoue, `web` et les workers ne sont pas
   recréés, l'ancienne version reste en service avec ses anciens fichiers
   remis en place et ses workers relancés, et les logs du `migrator`
   s'affichent dans le job.
8. **Attend `/up`** jusqu'à `"status":"ok"` (180 s, `HEALTH_TIMEOUT_S`), sinon
   affiche les logs de `web` et échoue.
9. Écrit le SHA en service dans `.image_tag`, et le précédent dans
   `.image_tag.previous` seulement s'il diffère : relancer le déploiement du
   même SHA ne perd pas la cible du retour arrière.

Le script lui-même n'est **pas** mis à jour par le déploiement : il tourne en
root et ne se réécrit pas depuis Internet. Après une modification de
`scripts/deploy.sh`, le recopier à la main (étape 2 ci-dessous).

> **Avant de déployer #1165** (`@adonisjs/queue` 0.8) : recopier
> `scripts/deploy.sh` sur le serveur. Sans l'étape 6, le `migrator` convertit
> `queue_schedules` pendant que les workers 0.6 tournent encore, ce que la
> librairie interdit.

### Mise en place (une fois)

**1. Utilisateur de déploiement** — sans mot de passe, hors du groupe `docker`
(qui équivaut à root) :

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
ssh-keygen -t ed25519 -N "" -C github-actions-deploy -f deploy_key   # sur votre poste
```

`/home/deploy/.ssh/authorized_keys` (propriétaire `deploy`, mode 600), une
seule ligne, limitée aux adresses du tailnet :

```
restrict,from="100.64.0.0/10,fd7a:115c:a1e0::/48" ssh-ed25519 AAAA… github-actions-deploy
```

**2. Le script, propriété de root** — ni `deploy` ni personne d'autre ne doit
pouvoir le modifier, ni modifier le dossier qui le contient :

```bash
sudo install -o root -g root -m 0755 scripts/deploy.sh /opt/stacks/fleetai/deploy.sh
sudo chown root:root /opt/stacks/fleetai && sudo chmod 755 /opt/stacks/fleetai
```

**2 bis. Accès à l'image si le paquet ghcr est privé** — `deploy.sh` tourne en
root, c'est donc root qui doit être connecté à `ghcr.io`. Token **classic**
(ghcr n'accepte pas les tokens fine-grained) avec le seul scope
`read:packages`, créé dans GitHub → Settings → Developer settings → Personal
access tokens (classic) ; noter sa date d'expiration :

```bash
read -rs TOKEN && echo "$TOKEN" | sudo docker login ghcr.io -u <utilisateur-github> --password-stdin; unset TOKEN
sudo docker pull ghcr.io/malolebrin/boat-management:latest   # doit réussir
```

Le token est stocké dans `/root/.docker/config.json`. À son expiration, le
déploiement échoue au `pull` (l'ancienne version reste en service) : refaire
le `docker login` avec un nouveau token. Côté CI rien à faire, le job `deploy`
se connecte avec `GITHUB_TOKEN`.

**2 ter. Surcharge propre au VPS (facultative)** — un
`/opt/stacks/fleetai/docker-compose.vps.yml` est ajouté par `deploy.sh` au
compose du dépôt (`-f docker-compose.prod.yml -f docker-compose.vps.yml`) pour
la validation, le pull et la relance. Il ne fait pas partie des fichiers repris
du dépôt : un déploiement ne le touche jamais. On y met ce qui ne vaut que pour
cette machine : Caddy désactivé (`profiles: ["standalone"]`) quand un proxy
partagé tourne à côté, réseau externe de ce proxy, limites de ressources. Ne pas
y figer ce que le dépôt fait évoluer (commande du `migrator`, volumes, image) :
la surcharge masquerait les mises à jour.

**2 quater. Accès aux fichiers si le dépôt est privé** — sans token, GitHub
répond 404 et le déploiement s'arrête au téléchargement de
`docker-compose.prod.yml`, avant d'avoir touché à la version en service. Créer
un token **fine-grained** (GitHub → Settings → Developer settings →
Fine-grained tokens) limité au dépôt `boat-management`, avec la seule
permission _Contents: Read-only_, et noter sa date d'expiration. Il ne remplace
pas celui de l'étape 2 bis, que ghcr exige au format classic. Le déposer dans
un fichier lisible par root seul :

```bash
sudo install -o root -g root -m 0600 /dev/null /opt/stacks/fleetai/.github_token
read -rs TOKEN && echo "$TOKEN" | sudo tee /opt/stacks/fleetai/.github_token >/dev/null; unset TOKEN
```

À son expiration, le déploiement échoue au téléchargement (`401`) : refaire la
seconde commande avec un nouveau token. Dépôt public : ne pas créer le fichier.

**3. sudo limité au script** — `sudo visudo -f /etc/sudoers.d/fleetai-deploy` :

```
deploy ALL=(root) NOPASSWD: /opt/stacks/fleetai/deploy.sh
```

**4. SSH : la clé ne peut lancer que le script** — dans
`/etc/ssh/sshd_config.d/50-fleetai-deploy.conf`, puis `sudo systemctl reload ssh` :

```
Match User deploy
    ForceCommand sudo -n /opt/stacks/fleetai/deploy.sh "$SSH_ORIGINAL_COMMAND"
    AuthenticationMethods publickey
    PermitTTY no
    AllowTcpForwarding no
    AllowAgentForwarding no
    AllowStreamLocalForwarding no
    PermitTunnel no
    X11Forwarding no
```

Quelle que soit la commande envoyée, sshd lance le script avec elle comme
**unique argument**, et le script refuse tout ce qui n'est pas un SHA.
Vérification : `ssh deploy@<vps> id` doit répondre
`[deploy] ERREUR : SHA attendu…`.

⚠️ **Tailscale SSH doit rester désactivé sur le VPS** (`tailscale set --ssh=false`) :
activé, il intercepte le port 22 du tailnet à la place d'OpenSSH, et
`ForceCommand` ne s'applique plus. Le port 22 reste fermé côté Internet
(pare-feu du fournisseur / `ufw`), ouvert sur l'interface `tailscale0` seulement.

**5. Tailscale** — dans la console d'administration :

- Policy (ACL) : déclarer les tags et n'ouvrir que le port 22 du VPS à `tag:ci`.
  Le VPS porte le tag `tag:fleetai-prod` (`tailscale up --advertise-tags=tag:fleetai-prod`).

  ```json
  "tagOwners": {
    "tag:ci": ["autogroup:admin"],
    "tag:fleetai-prod": ["autogroup:admin"]
  },
  "grants": [
    { "src": ["tag:ci"], "dst": ["tag:fleetai-prod"], "ip": ["tcp:22"] }
  ]
  ```

  Si la policy contient encore la règle par défaut « tout le monde vers tout »
  (`"src": ["*"], "dst": ["*"]`), `tag:ci` atteint tout le tailnet : la
  restreindre à vos utilisateurs (`autogroup:member`).

- Settings → OAuth clients : un client avec le scope **Auth Keys (write)** et le
  tag `tag:ci`. Les nœuds créés par la CI sont éphémères.

**6. GitHub** — Settings → Environments → `production` (créé au premier run du
job ; dans _Deployment branches and tags_, n'autoriser que les tags `v*`), secrets :

| Secret               | Valeur                                                   |
| -------------------- | -------------------------------------------------------- |
| `TS_OAUTH_CLIENT_ID` | identifiant du client OAuth Tailscale                    |
| `TS_OAUTH_SECRET`    | secret du client OAuth Tailscale                         |
| `DEPLOY_SSH_KEY`     | clé **privée** `deploy_key` (contenu complet du fichier) |
| `DEPLOY_HOST`        | nom MagicDNS ou IP tailnet du VPS (ex. `fleetai-vps`)    |

Variable facultative `DEPLOY_USER` (défaut `deploy`).

### Relancer un déploiement

Actions → **Docker** → _Run workflow_ en choisissant le **tag** comme ref
(onglet _Tags_ du sélecteur), ou _Re-run jobs_ sur le run du tag. Un dispatch
sur une branche ne déploie rien.

### Retour arrière

Redéployer une version précédente, c'est-à-dire une image déjà publiée
(`ghcr.io/malolebrin/boat-management:<sha>`) :

- **Depuis GitHub** : Actions → **Docker** → _Run workflow_ avec le tag
  précédent comme ref (liste : `git tag --sort=-creatordate`). Seuls les tags
  posés après #1110 contiennent le job `deploy`.
- **Depuis le VPS** :

  ```bash
  sudo /opt/stacks/fleetai/deploy.sh "$(cat /opt/stacks/fleetai/.image_tag.previous)"
  ```

Le déploiement reprend aussi le compose de ce SHA. Deux limites :

- **Les migrations ne reculent pas.** L'ancienne version tourne sur le schéma
  actuel : sans risque pour une migration additive (colonne, table). Si la
  migration a supprimé ou renommé quelque chose, il faut restaurer le dump
  pris juste avant le déploiement (`/backups/last/`, § 2), procédure au § 4.
- Un SHA antérieur à #1110 est refusé : son compose monte le volume Postgres
  sur l'ancien chemin, que Postgres 18 refuse.
- **Queue : pas de retour avant #1165.** La migration `upgrade_queue_storage`
  convertit les dates de `queue_schedules` en epoch ms (`bigint`), format que
  seul `@adonisjs/queue` 0.8 lit. Une version antérieure démarre, mais ses
  workers ne réclament plus aucune tâche planifiée. Revenir aussi loin, c'est
  restaurer le dump pris avant le déploiement de #1165 (§ 4).

### Commandes manuelles

`docker compose` lancé à la main lit `IMAGE_TAG`, sinon il prend `latest`. Pour
rester sur la version en service :

```bash
cd /opt/stacks/fleetai
sudo IMAGE_TAG="$(cat .image_tag)" docker compose -f docker-compose.prod.yml ps
```

### Dépannage

| Symptôme dans le job                   | Cause probable                                                           |
| -------------------------------------- | ------------------------------------------------------------------------ |
| `… injoignable sur le tailnet`         | ACL Tailscale, tag du VPS, ou VPS hors ligne                             |
| `Permission denied (publickey)`        | `authorized_keys`, option `from=` ou `DEPLOY_SSH_KEY`                    |
| `sudo: a password is required`         | fichier sudoers absent ou chemin du script différent                     |
| `Image … introuvable après 30 min`     | tag hors `main`, CI rouge ou `build-push` sauté : retagger un bon commit |
| `le migrator a terminé avec le code 1` | migration en échec : logs affichés au-dessus, ancienne version en ligne  |
| `/up ne répond pas "status":"ok"`      | nouvelle version démarrée mais malade : retour arrière ci-dessus         |

## 8. Santé des jobs (`/admin/jobs`, #1159)

Le back-office montre l'état de la queue sans accès au serveur :

| Signal                        | Lecture                                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Tâche planifiée « En retard » | prochain passage dépassé de 15 min : aucun worker ne tourne (`node ace queue:work`)                                    |
| File « Engorgée »             | le plus ancien job attend depuis 15 min : aucun worker n'écoute cette file (`--queue=ai`, `ai_batch`…)                 |
| Job bloqué                    | bail non renouvelé depuis 15 min : son worker est tombé et aucun autre ne tourne (un worker actif le reprend en 2 min) |
| Jobs en échec                 | tentatives épuisées ; message d'erreur tronqué, détail complet dans les logs                                           |

Les échecs définitifs sont gardés **14 jours** (1 000 au plus par file) ; les jobs aboutis ne sont pas conservés. La queue n'élague les vieux échecs qu'au prochain échec de la même file : la purge quotidienne `daily-purge-failed-queue-jobs` (01:25, `PurgeFailedQueueJobs`) garantit les 14 jours.

Un worker renouvelle le bail (`acquired_at`) de ses jobs en cours toutes les minutes (heartbeat, `@adonisjs/queue` 0.8, #1165) : un job long qui tourne n'est jamais pris pour bloqué. Un job dont le worker tombe (crash, `SIGKILL`) est remis en file au bout de deux minutes (`stalledThreshold`) ; la deuxième fois (`maxStalledCount` = 1), il **passe en échec** par `failed()` et apparaît dans « Jobs en échec ». La relance d'un échec depuis l'écran viendra dans un second temps ; un import CSV ou un export, lui, se relance depuis `/admin/data-transfers` (#1365).

## Hors périmètre

- La sauvegarde des médias Cloudinary, qui a sa propre option de backup. Un bateau
  supprimé reste récupérable 30 jours via la corbeille (#858), sans restaurer la base.
