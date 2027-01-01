/** Back-office plateforme (#1121) : réglages du tableau de bord `/admin`. */

/** Fenêtre glissante des indicateurs « récents ». */
export const ADMIN_DASHBOARD_RECENT_DAYS = 30

/** Nombre d'organisations listées dans « Dernières inscriptions ». */
export const ADMIN_DASHBOARD_RECENT_ORGANIZATIONS = 5

/** Écran Organisations (#1123). */
export const ADMIN_ORGANIZATIONS_PATH = '/admin/organizations'

/** Lignes par page de la liste des organisations. */
export const ADMIN_ORGANIZATIONS_PER_PAGE = 25

/** Écran Utilisateurs (#1124). */
export const ADMIN_USERS_PATH = '/admin/users'

/** Lignes par page de la liste des utilisateurs. */
export const ADMIN_USERS_PER_PAGE = 25

/** Écran Messages de contact (#1125). */
export const ADMIN_CONTACT_MESSAGES_PATH = '/admin/contact-messages'

/** Lignes par page de la liste des messages de contact. */
export const ADMIN_CONTACT_MESSAGES_PER_PAGE = 25

/** Longueur de l'aperçu du message dans la liste, en caractères. */
export const ADMIN_CONTACT_MESSAGE_EXCERPT_LENGTH = 140

/** Écran Consommation IA (#1126). */
export const ADMIN_AI_USAGE_PATH = '/admin/ai-usage'

/** Organisations par page du classement. */
export const ADMIN_AI_USAGE_PER_PAGE = 25

/** Mois de l'évolution des tokens, mois choisi compris. */
export const ADMIN_AI_USAGE_HISTORY_MONTHS = 6

/** Journal des actions admin (#1127). */
export const ADMIN_ACTIONS_PATH = '/admin/actions'

/** Entrées par page du journal. */
export const ADMIN_ACTIONS_PER_PAGE = 50

/**
 * Surcharge temporaire du quota IA (#1140) : durée maximale, en jours à
 * partir d'aujourd'hui. Au-delà, c'est un changement de plan, donc Stripe.
 */
export const ADMIN_AI_QUOTA_OVERRIDE_MAX_DAYS = 90

/** Plafond mensuel le plus haut qu'une surcharge peut poser (50 × le plan `pro`). */
export const ADMIN_AI_QUOTA_OVERRIDE_MAX_TOKENS = 50_000_000

/** Durée maximale, en mois, d'un abonnement ou d'une période offerts. */
export const ADMIN_OFFER_MAX_MONTHS = 24

/** Offre sans limite de durée. */
export const ADMIN_OFFER_FOREVER = 'forever'

/**
 * Durées proposées pour une offre : `'1'` à `'24'` mois, ou `forever`. Une
 * valeur explicite pour « sans limite » : un champ vide est refusé, il n'offre
 * jamais un abonnement à vie par mégarde.
 */
export const ADMIN_OFFER_DURATIONS: readonly string[] = [
  ...Array.from({ length: ADMIN_OFFER_MAX_MONTHS }, (_, index) => String(index + 1)),
  ADMIN_OFFER_FOREVER,
]

/** Écran Santé des jobs (#1159). */
export const ADMIN_JOBS_PATH = '/admin/jobs'

/** Lignes par page de la liste des jobs en échec. */
export const ADMIN_JOBS_FAILED_PER_PAGE = 25

/**
 * Retard toléré, en minutes, avant qu'un signal passe en alerte : tâche
 * planifiée dont le passage est dépassé, file dont le plus ancien job attend,
 * job pris en charge sans jamais finir.
 */
export const ADMIN_JOBS_LATE_MINUTES = 15

/** Fenêtre des échecs « récents » (tuile du tableau de bord, tâches planifiées). */
export const ADMIN_JOBS_RECENT_FAILURE_HOURS = 24

/** Jobs bloqués listés, les plus anciens d'abord. */
export const ADMIN_JOBS_STALLED_LIMIT = 20

/** Longueur du message d'erreur affiché, en caractères. */
export const ADMIN_JOBS_ERROR_EXCERPT_LENGTH = 300
/** Écran Abonnements (#1155). */
export const ADMIN_SUBSCRIPTIONS_PATH = '/admin/subscriptions'

/** Lignes par page de la liste des abonnements. */
export const ADMIN_SUBSCRIPTIONS_PER_PAGE = 25

/** Lignes au plus dans chaque liste de vigilance (périodes offertes, impayés, incomplets). */
export const ADMIN_SUBSCRIPTIONS_WATCHLIST_LIMIT = 10

/** Une période offerte qui finit dans ce nombre de jours entre dans la liste de vigilance. */
export const ADMIN_FREE_PERIOD_WATCH_DAYS = 14

/** Sans événement Stripe reçu depuis ce nombre d'heures, l'écran avertit. */
export const ADMIN_STRIPE_WEBHOOK_STALE_HOURS = 48

/** Fenêtre du décompte des événements Stripe par type, en jours. */
export const ADMIN_STRIPE_WEBHOOK_WINDOW_DAYS = 7

/** Écran Leads du simulateur (#1335). */
export const ADMIN_SIMULATOR_LEADS_PATH = '/admin/simulator-leads'

/** Export CSV de cet écran, avec les mêmes filtres. */
export const ADMIN_SIMULATOR_LEADS_EXPORT_PATH = '/admin/simulator-leads/export'

/** Lignes par page de la liste des leads. */
export const ADMIN_SIMULATOR_LEADS_PER_PAGE = 25

/** Écran Imports et exports (#1365). */
export const ADMIN_DATA_TRANSFERS_PATH = '/admin/data-transfers'

/** Lignes par page de la liste des imports ou des exports. */
export const ADMIN_DATA_TRANSFERS_PER_PAGE = 25

/**
 * Import ou export en file depuis plus de ces minutes sans avoir abouti :
 * bloqué. Même seuil que l'écran Jobs, pour que les deux disent la même chose.
 */
export const ADMIN_DATA_TRANSFERS_STALLED_MINUTES = ADMIN_JOBS_LATE_MINUTES

/** Écran Annonces plateforme (#1364). */
export const ADMIN_ANNOUNCEMENTS_PATH = '/admin/announcements'

/** Lignes par page de la liste des annonces. */
export const ADMIN_ANNOUNCEMENTS_PER_PAGE = 25

/** Extrait du message gardé au journal des actions admin. */
export const ADMIN_ANNOUNCEMENT_EXCERPT_LENGTH = 60
