import { DomainError } from '#exceptions/domain_error'

/**
 * Erreurs de l'API publique v1 et de ses jetons (#873). Elles étendent
 * `DomainError` : sous `/api/**` le handler répond en JSON
 * `{ error: kind, message }`, sur `/settings/api` par un flash et une
 * redirection — aucun controller ne les rattrape.
 */
const API_SETTINGS_PATH = '/settings/api'

/**
 * Ressource absente **ou appartenant à une autre organisation** : on répond 404
 * dans les deux cas, pour ne pas révéler qu'un identifiant existe ailleurs.
 */
export class ApiResourceNotFoundError extends DomainError {
  name = 'ApiResourceNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.api.notFound'
}

/** `?cursor=` présent mais illisible (tronqué, mal encodé, forgé). */
export class ApiInvalidCursorError extends DomainError {
  name = 'ApiInvalidCursorError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.api.invalidCursor'
}

/** Jeton à révoquer introuvable dans l'organisation de l'admin. */
export class ApiTokenNotFoundError extends DomainError {
  name = 'ApiTokenNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.api.tokenNotFound'
  readonly redirectTo = API_SETTINGS_PATH
}

/** Plafond de jetons actifs par organisation atteint. */
export class ApiTokenLimitReachedError extends DomainError {
  name = 'ApiTokenLimitReachedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.api.tokenLimitReached'
  readonly redirectTo = API_SETTINGS_PATH
}
