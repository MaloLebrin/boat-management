#!/usr/bin/env bash
# Mise en production self-host (#1110) — voir docs/dev/runbook.md, § 7.
#
#   deploy.sh <sha>    déploie l'image ghcr.io/malolebrin/boat-management:<sha>
#
# <sha> : SHA complet (40 caractères hexadécimaux) d'un commit de `main` dont
# l'image a été publiée par `.github/workflows/docker.yml`. Redéployer un SHA
# précédent = retour arrière.
#
# Installé sur le VPS à `/opt/stacks/fleetai/deploy.sh`, propriété de root, et
# lancé par l'utilisateur `deploy` via `sudo` (ForceCommand SSH). Le script
# n'est PAS mis à jour par le déploiement : il tourne en root, il ne se
# réécrit pas depuis Internet. Une nouvelle version se copie à la main.
#
# Étapes : récupère les fichiers de la stack au SHA demandé, tire l'image,
# fait un dump de la base, relance la stack (le `migrator` passe avant tout le
# reste), puis attend que `/up` réponde `"status":"ok"`. Toute étape en échec
# arrête le script avec un code non nul — et fait donc échouer le job CI.
set -Eeuo pipefail

STACK_DIR="${STACK_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
REPO="${DEPLOY_REPO:-MaloLebrin/boat-management}"
COMPOSE_FILE="docker-compose.prod.yml"
# Surcharge propre au VPS (réseau du proxy, limites de ressources, Caddy
# désactivé…), facultative. Elle n'est PAS dans le dépôt ni dans SYNCED_FILES :
# un déploiement ne la touche jamais. Présente, elle s'ajoute au compose du
# dépôt, aussi bien pour la validation et le pull que pour la relance.
LOCAL_OVERRIDE="docker-compose.vps.yml"
HEALTH_TIMEOUT_S="${HEALTH_TIMEOUT_S:-180}"
# Token GitHub en lecture seule (Contents: read), nécessaire quand le dépôt est
# privé. Fichier propriété de root, mode 0600 — voir docs/dev/runbook.md, § 7.
GITHUB_TOKEN_FILE=".github_token"

# Fichiers versionnés que la stack monte ou lit : repris du dépôt au SHA
# déployé, pour qu'une modification du compose arrive en production avec
# l'image qui va avec. Une personnalisation locale va dans `.env`, jamais ici.
SYNCED_FILES=(
  "$COMPOSE_FILE"
  Caddyfile
  docker/backup/hooks/10-verify-dump
  scripts/db_restore.sh
)

log() { echo "[deploy] $*"; }
fail() {
  echo "[deploy] ERREUR : $*" >&2
  exit 1
}

# Une seule valeur acceptée, strictement : elle arrive de SSH
# (`$SSH_ORIGINAL_COMMAND`) et finit dans une URL et un tag d'image.
SHA="${1:-}"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || fail "SHA attendu (40 caractères hexadécimaux), reçu : « ${SHA:0:64} »"
[ "$#" -eq 1 ] || fail "un seul argument attendu"

cd "$STACK_DIR"
[ -f .env ] || fail "$STACK_DIR/.env absent"

# Un déploiement à la fois, CI ou manuel.
exec 9>"$STACK_DIR/.deploy.lock"
flock -n 9 || fail "un autre déploiement est en cours"

export IMAGE_TAG="$SHA"
override_args=()
if [ -f "$LOCAL_OVERRIDE" ]; then
  log "Surcharge locale : $LOCAL_OVERRIDE"
  override_args=(-f "$STACK_DIR/$LOCAL_OVERRIDE")
fi
compose() { docker compose -f "$COMPOSE_FILE" "${override_args[@]}" "$@"; }
# Même chose avec le compose du SHA encore en copie temporaire.
compose_new() { docker compose -f "$tmp/$COMPOSE_FILE" "${override_args[@]}" --project-directory "$STACK_DIR" "$@"; }

on_error() {
  echo "[deploy] ERREUR : échec à la ligne $1 — état de la stack :" >&2
  compose ps -a >&2 || true
}
trap 'on_error $LINENO' ERR

# 1. Fichiers de la stack au SHA demandé, par l'API GitHub : elle accepte un
# token limité à ce dépôt. Sans fichier de token, l'appel est anonyme et ne
# marche que si le dépôt est public (GitHub répond 404 sur un dépôt privé).
github_token=""
if [ -f "$GITHUB_TOKEN_FILE" ]; then
  github_token="$(tr -d '[:space:]' <"$GITHUB_TOKEN_FILE")"
  [[ "$github_token" =~ ^[A-Za-z0-9_]+$ ]] || fail "$STACK_DIR/$GITHUB_TOKEN_FILE vide ou invalide"
fi
# En-têtes passés à curl par un descripteur (`-H @fichier`), jamais en
# argument : la ligne de commande est lisible par tous dans `ps`.
github_headers() {
  echo "Accept: application/vnd.github.raw+json"
  echo "X-GitHub-Api-Version: 2022-11-28"
  if [ -n "$github_token" ]; then echo "Authorization: Bearer $github_token"; fi
}
log "Récupération des fichiers de la stack ($SHA)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for f in "${SYNCED_FILES[@]}"; do
  mkdir -p "$tmp/$(dirname "$f")"
  curl -fsSL --retry 3 -H @<(github_headers) -o "$tmp/$f" \
    "https://api.github.com/repos/$REPO/contents/$f?ref=$SHA" ||
    fail "téléchargement de $f impossible — dépôt privé : vérifier $STACK_DIR/$GITHUB_TOKEN_FILE (absent, expiré ou sans accès au dépôt)"
done
compose_new config -q ||
  fail "$COMPOSE_FILE invalide au SHA $SHA"
# Avant #1110, le compose montait `pg_data` sur `/var/lib/postgresql/data`, que
# Postgres 18 refuse : un retour arrière aussi loin arrêterait la base.
if grep -Eq '^[[:space:]]*- [[:alnum:]_]+:/var/lib/postgresql/data' "$tmp/$COMPOSE_FILE"; then
  fail "le compose du SHA $SHA date d'avant #1110 (volume Postgres sur l'ancien chemin) — retour arrière impossible aussi loin"
fi

# 2. Image, tirée avec le compose du SHA encore en copie temporaire : un tag
# absent du registre arrête tout ici, avant d'avoir touché aux fichiers et à
# la stack en service.
log "Pull de l'image $IMAGE_TAG"
compose_new pull --quiet ||
  fail "pull de l'image $IMAGE_TAG impossible — fichiers et stack inchangés"

# Les fichiers ne remplacent ceux en place qu'une fois l'image disponible.
# Les versions en place sont gardées de côté : si les migrations échouent,
# l'ancienne version reste en service et retrouve ses fichiers.
restore_files() {
  log "Restauration des fichiers de la stack précédente"
  for f in "${SYNCED_FILES[@]}"; do
    if [ -f "$tmp/previous/$f" ]; then
      cp -p "$tmp/previous/$f" "$f"
    else
      rm -f "$f"
    fi
  done
}
for f in "${SYNCED_FILES[@]}"; do
  if [ -f "$f" ]; then
    mkdir -p "$tmp/previous/$(dirname "$f")"
    cp -p "$f" "$tmp/previous/$f"
  fi
done
for f in "${SYNCED_FILES[@]}"; do
  mkdir -p "$(dirname "$f")"
  install -m "$([[ "$f" == *.sh || "$f" == */hooks/* ]] && echo 0755 || echo 0644)" "$tmp/$f" "$f"
done

# 3. Dump de la base avant migration (runbook § 2, « Dump manuel avant un
# déploiement »). Sur une installation neuve, le service `backup` ne tourne
# pas encore : rien à sauvegarder.
if [ -n "$(compose ps -q --status running backup 2>/dev/null || true)" ]; then
  log "Dump de la base avant migration"
  if ! compose exec -T backup /backup.sh; then
    restore_files
    fail "dump pré-déploiement en échec — déploiement annulé"
  fi
fi

# 4. Arrêt des workers avant les migrations (#1165) : une migration du
# stockage de la queue ne doit pas tourner sous les workers de la version
# précédente, qui liraient ou écriraient l'ancien format pendant et après la
# conversion. `stop` laisse aux jobs en cours leur `stop_grace_period`. Si le
# déploiement échoue ensuite, les workers arrêtés repartent avec l'ancienne
# version.
QUEUE_WORKERS=(worker worker-ai worker-ai-batch)
stopped_workers=()
for service in "${QUEUE_WORKERS[@]}"; do
  if [ -n "$(compose ps -q --status running "$service" 2>/dev/null || true)" ]; then
    stopped_workers+=("$service")
  fi
done
restart_workers() {
  if [ "${#stopped_workers[@]}" -gt 0 ]; then
    log "Relance des workers de la version précédente : ${stopped_workers[*]}"
    compose start "${stopped_workers[@]}" || true
  fi
}
if [ "${#stopped_workers[@]}" -gt 0 ]; then
  log "Arrêt des workers : ${stopped_workers[*]}"
  if ! compose stop "${stopped_workers[@]}"; then
    restore_files
    restart_workers
    fail "arrêt des workers en échec — déploiement annulé"
  fi
fi

# 5. Relance. `web` et les workers dépendent du `migrator`
# (`service_completed_successfully`) : une migration en échec fait échouer
# `up`, et l'ancienne version reste en service, workers relancés.
log "Démarrage de la stack"
if ! compose up -d --remove-orphans; then
  compose logs --no-color --tail 100 migrator >&2 || true
  restore_files
  restart_workers
  fail "docker compose up en échec"
fi

migrator_id="$(compose ps -aq migrator)"
migrator_exit="$(docker inspect -f '{{.State.ExitCode}}' "$migrator_id")"
if [ "$migrator_exit" != "0" ]; then
  compose logs --no-color --tail 100 migrator >&2 || true
  restore_files
  restart_workers
  fail "le migrator a terminé avec le code $migrator_exit"
fi

# 6. Healthcheck : `/up` répond 200 et `"status":"ok"` quand la base répond.
log "Attente de /up (${HEALTH_TIMEOUT_S} s max)"
deadline=$((SECONDS + HEALTH_TIMEOUT_S))
body=""
until body="$(compose exec -T web wget -qO- http://127.0.0.1:3333/up 2>/dev/null)" &&
  [[ "$body" == *'"status":"ok"'* ]]; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    compose logs --no-color --tail 100 web >&2 || true
    fail "/up ne répond pas \"status\":\"ok\" après ${HEALTH_TIMEOUT_S} s (dernière réponse : ${body:-aucune})"
  fi
  sleep 5
done

# Trace du SHA en service : `docker compose` lancé à la main doit reprendre
# ce tag (IMAGE_TAG=$(cat .image_tag)), sinon il retomberait sur `latest`.
# Redéployer le même SHA (relance du job) ne doit pas écraser la version
# précédente, cible du retour arrière.
if [ -f .image_tag ] && [ "$(cat .image_tag)" != "$SHA" ]; then
  cp .image_tag .image_tag.previous
fi
echo "$SHA" >.image_tag

log "OK — $SHA en production : $body"
