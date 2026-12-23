# 2026-12-24 — Release : script commun à plusieurs dépôts

`pnpm release` reposait sur un script bash propre à ce dépôt, alors que d'autres projets avaient le leur, avec d'autres options. Le même script sert maintenant partout.

- **`scripts/release.mjs`** remplace `scripts/release.sh`. `fix`, `feat` et `major` ne changent pas ; `patch`, `minor` et un numéro précis (`1.6.0`) sont aussi acceptés. Nouvelles options `--commit <ref>` (un autre commit de `main`) et `--dry-run` (aperçu sans rien créer).
- **Depuis n'importe quelle branche.** Le script tague `origin/main` : il n'exige plus un arbre propre ni `HEAD` = `origin/main`. Les commits locaux non poussés ne partent pas, et il le signale.
- **Push en échec** : le tag local est retiré, le lancement suivant reprend le même numéro.
- **`scripts/release_config.mjs`** (nouveau) : réglages propres au dépôt. `release.mjs` et `release_notes.mjs` sont identiques d'un dépôt à l'autre ; leurs commentaires et messages sont en anglais, les notes de la Release restent en français.
- **Notes.** Une fiche dont le titre se réduit à la date est désignée par son premier sous-titre.
- **CI.** `release.sh` sort de la commande `shellcheck`.
- **Tests.** `tests/unit/hygiene/release.spec.ts` : calcul de version, options, et releases complètes dans des dépôts git jetables (`gh` remplacé).
