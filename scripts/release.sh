#!/usr/bin/env bash
# Crée et pousse le prochain tag de version, puis sa Release GitHub (#1110),
# avec des notes en français tirées de scripts/release_notes.mjs (#1137).
# Le push du tag `v*` déclenche la mise en production (job `deploy` de
# `.github/workflows/docker.yml`) — voir docs/dev/runbook.md, § 7.
#
#   pnpm release <fix|feat|major> [--yes]
#
#   fix    v1.2.3 → v1.2.4   correctif
#   feat   v1.2.3 → v1.3.0   fonctionnalité
#   major  v1.2.3 → v2.0.0   rupture
#
# Ne tague que `origin/main` : arbre propre et HEAD à jour exigés. Sans tag
# existant, on part de v0.0.0. `--yes` saute la confirmation.

set -Eeuo pipefail

die() {
  echo "✖ $*" >&2
  exit 1
}

usage() {
  echo "Usage : pnpm release <fix|feat|major> [--yes]" >&2
  exit 2
}

BUMP=""
ASSUME_YES=false
for arg in "$@"; do
  case "$arg" in
    fix | feat | major)
      [ -z "$BUMP" ] || usage
      BUMP="$arg"
      ;;
    -y | --yes) ASSUME_YES=true ;;
    -h | --help) usage ;;
    *)
      echo "Argument inconnu : $arg" >&2
      usage
      ;;
  esac
done
[ -n "$BUMP" ] || usage

# `gh` est vérifié avant tout : un tag poussé sans Release serait à rattraper.
command -v git >/dev/null || die "git introuvable"
command -v node >/dev/null || die "node introuvable (notes de release)"
command -v gh >/dev/null || die "gh (GitHub CLI) introuvable : https://cli.github.com"
gh auth status >/dev/null 2>&1 || die "gh n'est pas connecté : lancez « gh auth login »"
# URL lue par GitHub, pas déduite d'`origin` : un jeton dans l'URL du remote
# finirait dans les notes publiques de la Release.
REPO_URL="$(gh repo view --json url -q .url)" || die "dépôt GitHub introuvable (gh repo view)"

cd "$(git rev-parse --show-toplevel)"

git fetch origin main --tags --quiet
[ -z "$(git status --porcelain)" ] || die "arbre de travail non propre : commitez ou remisez vos changements"
HEAD_SHA="$(git rev-parse HEAD)"
MAIN_SHA="$(git rev-parse origin/main)"
[ "$HEAD_SHA" = "$MAIN_SHA" ] ||
  die "HEAD ($(git rev-parse --short HEAD)) n'est pas origin/main ($(git rev-parse --short origin/main)) : « git switch main && git pull --ff-only »"

# Source de vérité : les tags d'`origin`, pas ceux du clone (un tag local
# jamais poussé, ou supprimé sur GitHub, fausserait le calcul). Seules les
# versions strictes vX.Y.Z comptent : un `v1.2.3-rc.1` est ignoré.
LAST_TAG="$(git ls-remote --tags --refs origin 'refs/tags/v*' |
  sed -n 's#^.*refs/tags/##p' |
  grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' |
  sed 's/^v//' | sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1 |
  sed 's/^./v&/' || true)"
CURRENT="${LAST_TAG:-v0.0.0}"
[[ "$CURRENT" =~ ^v([0-9]+)\.([0-9]+)\.([0-9]+)$ ]] || die "dernier tag illisible : $CURRENT"
MAJOR="${BASH_REMATCH[1]}"
MINOR="${BASH_REMATCH[2]}"
PATCH="${BASH_REMATCH[3]}"

case "$BUMP" in
  fix) PATCH=$((PATCH + 1)) ;;
  feat)
    MINOR=$((MINOR + 1))
    PATCH=0
    ;;
  major)
    MAJOR=$((MAJOR + 1))
    MINOR=0
    PATCH=0
    ;;
esac
NEXT="v$MAJOR.$MINOR.$PATCH"

if git rev-parse -q --verify "refs/tags/$NEXT" >/dev/null ||
  [ -n "$(git ls-remote --tags origin "refs/tags/$NEXT")" ]; then
  die "le tag $NEXT existe déjà"
fi

if [ -n "$LAST_TAG" ]; then
  CHANGES="$(git log --oneline --no-merges "$LAST_TAG..HEAD")"
  [ -n "$CHANGES" ] || die "aucun commit depuis $LAST_TAG : rien à publier"
else
  CHANGES="$(git log --oneline --no-merges -n 20 HEAD)"
fi

echo "Version actuelle : ${LAST_TAG:-aucune}"
echo "Nouvelle version : $NEXT ($BUMP)"
echo "Commit           : $(git log -1 --format='%h %s' HEAD)"
echo
echo "Commits inclus :"
printf '%s\n' "$CHANGES" | sed 's/^/  /'
echo

# Notes écrites avant le tag : une erreur du générateur n'a encore rien poussé.
NOTES_FILE="$(mktemp)"
trap 'rm -f "$NOTES_FILE"' EXIT
node scripts/release_notes.mjs "$LAST_TAG" "$NEXT" "$HEAD_SHA" "$REPO_URL" >"$NOTES_FILE" ||
  die "génération des notes de release impossible"
echo "Notes de la Release :"
sed 's/^/  │ /' "$NOTES_FILE"
echo
echo "⚠ Pousser $NEXT met ce commit en production."

if [ "$ASSUME_YES" != true ]; then
  read -r -p "Créer et pousser $NEXT ? [y/N] " answer
  [[ "$answer" =~ ^[yYoO]$ ]] || die "annulé"
fi

git tag -a "$NEXT" -m "$NEXT" "$HEAD_SHA"
git push origin "refs/tags/$NEXT"
echo "✔ Tag $NEXT poussé : déploiement lancé."

# Le tag est déjà en ligne : un échec ici ne l'annule pas.
if ! gh release create "$NEXT" --verify-tag --notes-file "$NOTES_FILE" --title "$NEXT"; then
  echo "✖ Release GitHub non créée. Le déploiement suit son cours ; pour la créer :" >&2
  echo "    node scripts/release_notes.mjs '$LAST_TAG' $NEXT $HEAD_SHA $REPO_URL > notes.md" >&2
  echo "    gh release create $NEXT --verify-tag --notes-file notes.md --title $NEXT" >&2
  exit 1
fi
echo "✔ Release $NEXT créée."

echo "Suivi du déploiement : $REPO_URL/actions/workflows/docker.yml"
