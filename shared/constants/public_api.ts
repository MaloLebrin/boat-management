/**
 * Réglages de l'API publique v1 (#873), partagés entre le backend (limiteur,
 * service des jetons) et l'écran `/settings/api`.
 */

/** Préfixe des routes ; une v2 vivra à côté, jamais à la place. */
export const API_V1_PREFIX = '/api/v1'

/** Requêtes par minute et par jeton (`apiV1Throttle`). */
export const API_RATE_LIMIT_PER_MINUTE = 600

/** Jetons actifs (non expirés) par organisation. */
export const API_MAX_TOKENS_PER_ORGANIZATION = 20

/** Préfixe des secrets : repérable par les scanners de fuite de secrets. */
export const API_TOKEN_PREFIX = 'fai_'

/** `type` des lignes de `auth_access_tokens` pour ces jetons. */
export const API_TOKEN_TYPE = 'organization_api_token'

/** Taille de page par défaut et maximale de `/api/v1`. */
export const API_PAGE_DEFAULT_LIMIT = 50
export const API_PAGE_MAX_LIMIT = 100

/** Clé du flash qui porte le secret d'un jeton tout juste créé. */
export const API_TOKEN_SECRET_FLASH_KEY = 'apiTokenSecret'
