import { inject } from '@adonisjs/core'
import { Secret } from '@adonisjs/core/helpers'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract, TransactionClientContract } from '@adonisjs/lucid/types/database'
import { AccessToken } from '@adonisjs/auth/access_tokens'
import Organization from '#models/organization'
import type User from '#models/user'
import AuditLogService from '#services/audit_log_service'
import { ApiTokenLimitReachedError, ApiTokenNotFoundError } from '#exceptions/api_errors'
import {
  API_MAX_TOKENS_PER_ORGANIZATION,
  API_RATE_LIMIT_PER_MINUTE,
  API_TOKEN_PREFIX,
  API_TOKEN_TYPE,
} from '#shared/constants/public_api'
import {
  isApiTokenScope,
  type ApiTokenDbRow,
  type ApiTokenExpiration,
  type ApiTokenRow,
  type CreateApiTokenInput,
  type CreatedApiToken,
  type SettingsApiProps,
  type VerifiedApiToken,
} from '#shared/types/public_api'
import { toApiTokenRow } from '#transformers/public_api_transformer'

const TABLE = 'auth_access_tokens'
const BEARER = /^Bearer\s+(\S+)$/i
const SECONDS_PER_DAY = 86_400
/** Longueur du secret, celle du `DbAccessTokensProvider` par défaut. */
const TOKEN_SECRET_LENGTH = 40

/** Colonnes de `auth_access_tokens` relues pour vérifier un jeton. */
interface TokenRow {
  id: number
  tokenable_id: number
  type: string
  name: string | null
  hash: string
  abilities: string
  created_at: Date
  updated_at: Date
  last_used_at: Date | null
  expires_at: Date | null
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

  async countActive(
    organizationId: number,
    client: QueryClientContract = db.connection()
  ): Promise<number> {
    const result = await client
      .from(TABLE)
      .where('tokenable_id', organizationId)
      .where('type', API_TOKEN_TYPE)
      .where((q) => q.whereNull('expires_at').orWhere('expires_at', '>', new Date()))
      .count('* as total')
      .first()
    return Number(result?.total ?? 0)
  }

  /**
   * Crée un jeton et rend son secret **en clair, une seule fois**.
   *
   * Tout se passe dans une transaction, la ligne de l'organisation verrouillée
   * (`FOR UPDATE`) : deux créations simultanées ne peuvent pas lire le même
   * compte et dépasser ensemble le plafond, et l'insertion, son créateur et
   * l'audit partent ou échouent ensemble — jamais de jeton valide sans trace.
   * L'insertion reprend celle du `DbAccessTokensProvider`
   * (`AccessToken.createTransientToken`) pour y poser `created_by_user_id`.
   */
  async create(organization: Organization, user: User, input: CreateApiTokenInput) {
    const scopes = [...new Set(input.scopes.filter(isApiTokenScope))]

    return db.transaction(async (trx) => {
      await Organization.query({ client: trx })
        .select('id')
        .where('id', organization.id)
        .forUpdate()
        .firstOrFail()

      if ((await this.countActive(organization.id, trx)) >= API_MAX_TOKENS_PER_ORGANIZATION) {
        throw new ApiTokenLimitReachedError()
      }

      const transient = AccessToken.createTransientToken(
        organization.id,
        TOKEN_SECRET_LENGTH,
        input.expiresInDays === null ? undefined : input.expiresInDays * SECONDS_PER_DAY
      )
      const now = new Date()
      const [inserted] = await trx
        .table(TABLE)
        .insert({
          tokenable_id: organization.id,
          type: API_TOKEN_TYPE,
          name: input.name,
          hash: transient.hash,
          abilities: JSON.stringify(scopes),
          created_by_user_id: user.id,
          created_at: now,
          updated_at: now,
          last_used_at: null,
          expires_at: transient.expiresAt ?? null,
        })
        .returning('id')
      const tokenId = Number(typeof inserted === 'object' ? inserted.id : inserted)

      await this.auditLogService.log({
        organizationId: organization.id,
        userId: user.id,
        action: 'api_token.create',
        entityType: 'api_token',
        entityId: tokenId,
        metadata: { name: input.name, scopes, expiresInDays: input.expiresInDays },
        client: trx,
      })

      const token = new AccessToken({
        identifier: tokenId,
        tokenableId: organization.id,
        type: API_TOKEN_TYPE,
        prefix: API_TOKEN_PREFIX,
        secret: transient.secret,
        name: input.name,
        hash: transient.hash,
        abilities: scopes,
        createdAt: now,
        updatedAt: now,
        lastUsedAt: null,
        expiresAt: transient.expiresAt ?? null,
      })
      const created: CreatedApiToken = { name: input.name, secret: token.value!.release() }
      return created
    })
  }

  /** Révoque un jeton **de cette organisation** ; un id d'ailleurs lève un 404. */
  async revoke(organization: Organization, user: User, tokenId: number): Promise<void> {
    await db.transaction(async (trx) => {
      const deleted = await trx
        .from(TABLE)
        .where('id', tokenId)
        .where('tokenable_id', organization.id)
        .where('type', API_TOKEN_TYPE)
        .delete()
      if (Number(deleted) === 0) throw new ApiTokenNotFoundError()

      await this.auditLogService.log({
        organizationId: organization.id,
        userId: user.id,
        action: 'api_token.revoke',
        entityType: 'api_token',
        entityId: tokenId,
        client: trx,
      })
    })
  }

  /**
   * Révoque tous les jetons créés par ce compte, toutes organisations
   * confondues : coupure des accès ou suspension depuis le back-office
   * plateforme (#1135). Pas de ligne `audit_logs` : l'appelant consigne son
   * geste au journal des actions admin, dans la même transaction. Rend le
   * nombre de jetons supprimés.
   */
  async revokeAllCreatedBy(userId: number, trx: TransactionClientContract): Promise<number> {
    const deleted: unknown = await trx
      .from(TABLE)
      .where('created_by_user_id', userId)
      .where('type', API_TOKEN_TYPE)
      .delete()
    return Number(Array.isArray(deleted) ? deleted[0] : deleted) || 0
  }

  /**
   * `Authorization: Bearer <secret>` → jeton et organisation. `null` pour un
   * en-tête absent ou mal formé, un jeton inconnu, révoqué ou expiré : le
   * middleware répond le même 401 dans tous ces cas.
   */
  async verifyBearer(
    header: string | undefined | null
  ): Promise<VerifiedApiToken<Organization, AccessToken> | null> {
    const match = header ? BEARER.exec(header.trim()) : null
    if (!match) return null

    const token = await this.#verify(new Secret(match[1]))
    if (!token) return null

    const organization = await Organization.find(Number(token.tokenableId))
    if (!organization) return null
    return { token, organization }
  }

  /**
   * Comme `DbAccessTokensProvider.verify`, à une différence près : le provider
   * écrit `last_used_at` **avant** de comparer le hash, si bien qu'un secret
   * faux posé sur un identifiant valide (les identifiants se suivent) rafraîchit
   * la « dernière utilisation » affichée et coûte une écriture par essai. Ici,
   * on n'écrit qu'après un hash juste et un jeton non expiré.
   */
  async #verify(value: Secret<string>): Promise<AccessToken | null> {
    const decoded = AccessToken.decode(API_TOKEN_PREFIX, value.release())
    if (!decoded) return null

    const row: TokenRow | null = await db
      .from(TABLE)
      .where('id', decoded.identifier)
      .where('type', API_TOKEN_TYPE)
      .select(
        'id',
        'tokenable_id',
        'type',
        'name',
        'hash',
        'abilities',
        'created_at',
        'updated_at',
        'last_used_at',
        'expires_at'
      )
      .first()
    if (!row) return null

    const token = new AccessToken({
      identifier: row.id,
      tokenableId: row.tokenable_id,
      type: row.type,
      name: row.name,
      hash: row.hash,
      abilities: JSON.parse(row.abilities),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastUsedAt: row.last_used_at,
      expiresAt: row.expires_at,
    })
    if (!token.verify(decoded.secret) || token.isExpired()) return null

    await db.from(TABLE).where('id', row.id).update({ last_used_at: new Date() })
    return token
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
