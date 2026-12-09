/**
 * API publique v1 (#873) : jetons d'accès de l'organisation et contrat JSON de
 * `/api/v1`. Partagé entre le backend (service, middleware, transformers) et
 * l'écran `/settings/api`.
 */
import type { BoatOwnerBoatSummary } from '#shared/types/boat'
import type { BoatStatus } from '#shared/types/boat_status'

/**
 * Portées d'un jeton. Version 1 en lecture seule : les portées d'écriture
 * (`write:maintenance`, `write:reservations`) arriveront avec les routes qui
 * les consomment.
 */
export const API_TOKEN_SCOPES = [
  'read:boats',
  'read:maintenance',
  'read:reservations',
  'read:invoices',
  'read:clients',
] as const

export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number]

export function isApiTokenScope(value: string): value is ApiTokenScope {
  return (API_TOKEN_SCOPES as readonly string[]).includes(value)
}

/** Durées de validité proposées à la création ; `never` = sans expiration. */
export const API_TOKEN_EXPIRATIONS = ['30', '90', '365', 'never'] as const

export type ApiTokenExpiration = (typeof API_TOKEN_EXPIRATIONS)[number]

/** Un jeton tel que l'affiche `/settings/api` — jamais son secret. */
export interface ApiTokenRow {
  id: number
  name: string
  scopes: ApiTokenScope[]
  createdAt: string | null
  lastUsedAt: string | null
  expiresAt: string | null
  expired: boolean
  createdByName: string | null
}

/** Secret d'un jeton tout juste créé, affiché une seule fois. */
export interface CreatedApiToken {
  name: string
  secret: string
}

/** Données d'entrée validées de la création d'un jeton. */
export interface CreateApiTokenInput {
  name: string
  scopes: ApiTokenScope[]
  expiresInDays: number | null
}

/** Props de la page `settings/api`. */
export interface SettingsApiProps {
  tokens: ApiTokenRow[]
  createdToken: CreatedApiToken | null
  maxTokens: number
  rateLimitPerMinute: number
}

/** Une page de résultats de `/api/v1` (pagination par curseur). */
export interface ApiV1Page<T> {
  data: T[]
  /** À renvoyer en `?cursor=` pour la page suivante ; `null` en fin de liste. */
  nextCursor: string | null
}

/** Paramètres de pagination normalisés. */
export interface ApiV1PageParams {
  cursor: number | null
  limit: number
}

/** Un bateau exposé par l'API. */
export interface ApiV1Boat extends BoatOwnerBoatSummary {
  status: BoatStatus
  yearBuilt: number | null
  createdAt: string | null
  updatedAt: string | null
}

/**
 * Ligne brute de `auth_access_tokens` jointe à son créateur, telle que la lit
 * `ApiTokenService.listForOrganization` avant `toApiTokenRow`.
 */
export interface ApiTokenDbRow {
  id: number
  name: string | null
  abilities: string
  created_at: Date | string | null
  last_used_at: Date | string | null
  expires_at: Date | string | null
  creator_full_name: string | null
  creator_email: string | null
}

/**
 * Jeton vérifié et son organisation (`ApiTokenService.verifyBearer`). Générique
 * parce que `shared/` n'importe ni les modèles ni `@adonisjs/auth` : le service
 * l'instancie avec `Organization` et `AccessToken`.
 */
export interface VerifiedApiToken<TOrganization, TToken> {
  token: TToken
  organization: TOrganization
}

/** Codes d'erreur propres à l'authentification de `/api/v1`. */
export type ApiV1AuthErrorCode = 'unauthorized' | 'plan_not_allowed' | 'insufficient_scope'

export interface ApiV1AuthErrorBody {
  error: ApiV1AuthErrorCode
  message: string
}
