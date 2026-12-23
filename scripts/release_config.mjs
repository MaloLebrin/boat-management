// Réglages de `pnpm release` propres à ce dépôt (scripts/release.mjs est commun
// à plusieurs dépôts et ne se modifie pas ici).

export default {
  /** Langue des notes de la Release GitHub. */
  locale: 'fr',
  /** Ce que déclenche le tag, affiché avant la confirmation. */
  effect: 'Pousser ce tag met ce commit en production (docs/dev/runbook.md, § 7).',
  /** Workflow à suivre une fois le tag poussé. */
  workflow: 'docker.yml',
  /** La Release GitHub est créée par le script (`gh`), pas par un workflow. */
  publishRelease: true,
}
