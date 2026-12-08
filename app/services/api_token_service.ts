import { inject } from '@adonisjs/core'
import { Secret } from '@adonisjs/core/helpers'
import db from '@adonisjs/lucid/services/db'
import type { AccessToken } from '@adonisjs/auth/access_tokens'
import Organization from '#models/organization'
import type User from '#models/user'
import AuditLogService from '#services/audit_log_service'
import { ApiTokenLimitReachedError, ApiTokenNotFoundError } from '#exceptions/api_errors'
import {
  API_MAX_TOKENS_PER_ORGANIZATION,
  API_RATE_LIMIT_PER_MINUTE,
  API_TOKEN_TYPE,
} from '#shared/constants/public_api'
import {
  isApiTokenScope,
  type ApiTokenExpiration,
  type ApiTokenRow,
  type CreateApiTokenInput,
  type CreatedApiToken,
  type SettingsApiProps,
} from '#shared/types/public_api'
import { toApiTokenRow, type ApiTokenDbRow } from '#transformers/public_api_transformer'

const TABLE = 'auth_access_tokens'
const BEARER = /^Bearer\s+(\S+)$/i
const SECONDS_PER_DAY = 86_400

/** Jeton vérifié et son organisation, tels que les lit le middleware `apiToken`. */
export interface VerifiedApiToken {
  token: AccessToken
  organization: Organization
}

/**
 * Jetons de l'API publique v1 (#873), portés par l'organisation. S'appuie sur
 * le `DbAccessTokensProvider` d'`@adonisjs/auth` (`Organization.accessTokens`) :
 * le secret n'est jamais stocké, seulement son hash, et il n'est rendu qu'à la
 * création.
 */
@inject()
export default class ApiTokenService {
  constructor(private auditLogService: AuditLogService) {}

  async listForOrganization(organizationId: number): Promise<ApiTokenRow[]> {
    const rows: ApiTokenDbRow[] = await db
      .from(TABLE)
      .leftJoin('users', 'users.id', `${TABLE}.created_by_user_id`)
      .where(`${TABLE}.tokenable_id`, organizationId)
      .where(`${TABLE}.type`, API_TOKEN_TYPE)
      .orderBy(`${TABLE}.id`, 'desc')
      .select(
        `${TABLE}.id`,
        `${TABLE}.name`,
        `${TABLE}.abilities`,
        `${TABLE}.created_at`,
        `${TABLE}.last_used_at`,
        `${TABLE}.expires_at`,
        'users.full_name as creator_full_name',
        'users.email as creator_email'
      )
    return rows.map((row) => toApiTokenRow(row))
  }

  async countActive(organizationId: number): Promise<number> {
    const result = await db
      .from(TABLE)
      .where('tokenable_id', organizationId)
      .where('type', API_TOKEN_TYPE)
      .where((q) => q.whereNull('expires_at').orWhere('expires_at', '>', new Date()))
      .count('* as total')
      .first()
    return Number(result?.total ?? 0)
  }

  /**
   * Crée un jeton et rend son secret **en clair, une seule fois**. Les portées
   * inconnues sont écartées par le validator en amont ; on les refiltre ici pour
   * qu'aucun appelant ne puisse stocker une portée que l'API ne connaît pas.
   */
  async create(organization: Organization, user: User, input: CreateApiTokenInput) {
    if ((await this.countActive(organization.id)) >= API_MAX_TOKENS_PER_ORGANIZATION) {
      throw new ApiTokenLimitReachedError()
    }

    const scopes = [...new Set(input.scopes.filter(isApiTokenScope))]
    const token = await Organization.accessTokens.create(organization, scopes, {
      name: input.name,
      expiresIn: input.expiresInDays === null ? undefined : input.expiresInDays * SECONDS_PER_DAY,
    })
    await db
      .from(TABLE)
      .where('id', Number(token.identifier))
      .update({ created_by_user_id: user.id })

    await this.auditLogService.log({
      organizationId: organization.id,
      userId: user.id,
      action: 'api_token.create',
      entityType: 'api_token',
      entityId: Number(token.identifier),
      metadata: { name: input.name, scopes, expiresInDays: input.expiresInDays },
    })

    const created: CreatedApiToken = { name: input.name, secret: token.value!.release() }
    return created
  }

  /** Révoque un jeton **de cette organisation** ; un id d'ailleurs lève un 404. */
  async revoke(organization: Organization, user: User, tokenId: number): Promise<void> {
    const deleted = await Organization.accessTokens.delete(organization, tokenId)
    if (deleted === 0) throw new ApiTokenNotFoundError()

    await this.auditLogService.log({
      organizationId: organization.id,
      userId: user.id,
      action: 'api_token.revoke',
      entityType: 'api_token',
      entityId: tokenId,
    })
  }

  /**
   * `Authorization: Bearer <secret>` → jeton et organisation. `null` pour un
   * en-tête absent ou mal formé, un jeton inconnu, révoqué ou expiré : le
   * middleware répond le même 401 dans tous ces cas.
   */
  async verifyBearer(header: string | undefined | null): Promise<VerifiedApiToken | null> {
    const match = header ? BEARER.exec(header.trim()) : null
    if (!match) return null

    const token = await Organization.accessTokens.verify(new Secret(match[1]))
    if (!token) return null

    const organization = await Organization.find(Number(token.tokenableId))
    if (!organization) return null
    return { token, organization }
  }

  /**
   * Props de `/settings/api`. Le secret d'un jeton tout juste créé n'arrive
   * que par le flash qui suit sa création : affiché une fois, introuvable
   * ensuite.
   */
  async settingsProps(organizationId: number, flashed: unknown): Promise<SettingsApiProps> {
    return {
      tokens: await this.listForOrganization(organizationId),
      createdToken: isCreatedApiToken(flashed) ? flashed : null,
      maxTokens: API_MAX_TOKENS_PER_ORGANIZATION,
      rateLimitPerMinute: API_RATE_LIMIT_PER_MINUTE,
    }
  }
}

function isCreatedApiToken(value: unknown): value is CreatedApiToken {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.name === 'string' && typeof candidate.secret === 'string'
}

/** `30` / `90` / `365` / `never` → nombre de jours, `null` sans expiration. */
export function expirationToDays(expiresIn: ApiTokenExpiration): number | null {
  return expiresIn === 'never' ? null : Number(expiresIn)
}
