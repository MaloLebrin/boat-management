/**
 * Limites de taille des composants Vue et des composables (#1065).
 *
 * `max-lines` est une **erreur** : `pnpm lint` échoue dès qu'un fichier dépasse
 * la limite. Les fichiers listés ci-dessous dépassaient déjà au moment où la
 * règle est devenue bloquante ; ils en sont exemptés le temps d'être découpés.
 *
 * Règle du cliquet : on **retire** un fichier de ces listes (quand il repasse
 * sous la limite) ou on **baisse** son plafond ; on n'en **ajoute jamais** et
 * on ne relève aucun plafond. Un nouveau fichier trop long se découpe, il ne
 * s'exempte pas — ni ici, ni par un `eslint-disable max-lines`.
 * `tests/unit/hygiene/max_lines_ratchet.spec.ts` le vérifie : il échoue si une
 * liste grossit, si un plafond monte, si un fichier listé est repassé sous la
 * limite sans en être retiré, ou si la règle est désactivée par un commentaire.
 */

/**
 * Options de comptage communes : lignes vides et commentaires ne comptent pas.
 * Les chiffres ci-dessous sont mesurés avec ces options, pas en lignes brutes.
 */
export const MAX_LINES_COUNTING = { skipBlankLines: true, skipComments: true }

export const VUE_MAX_LINES = 250

/**
 * Même seuil que les composants : au 2026-12-08, 81 composables sur 82 font
 * 222 lignes ou moins (médiane 50, 95ᵉ centile 189), le seul au-delà en fait 491.
 */
export const COMPOSABLE_MAX_LINES = 250

export const COMPOSABLE_FILES = ['inertia/composables/**/*.ts']

/**
 * Fichiers `.vue` au-delà de 250 lignes au 2026-12-08, avec leur **plafond** :
 * leur taille ce jour-là, comptée par la règle. Un fichier exempté ne peut donc
 * pas grossir non plus — on baisse un plafond, on ne le relève jamais.
 */
export const VUE_MAX_LINES_EXCEPTIONS = {
  'inertia/components/boats/show/BoatShowTabContent.vue': 254,
  'inertia/pages/boats/engine_show.vue': 340,
  'inertia/pages/design_system.vue': 570,
  'inertia/pages/marketing/home.vue': 428,
  'inertia/pages/marketing/simulator.vue': 283,
}

/** Composables au-delà de 250 lignes au 2026-12-08, avec leur plafond (714 lignes brutes). */
export const COMPOSABLE_MAX_LINES_EXCEPTIONS = {
  'inertia/composables/use_offline_queue.ts': 491,
}
