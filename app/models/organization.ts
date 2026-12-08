import { OrganizationSchema } from '#database/schema'
import OrganizationAiKey from '#models/organization_ai_key'
import OrganizationModule from '#models/organization_module'
import Port from '#models/port'
import Subscription from '#models/subscription'
import { column, hasMany, hasOne } from '@adonisjs/lucid/orm'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import { API_TOKEN_PREFIX, API_TOKEN_TYPE } from '#shared/constants/public_api'
import type { HasMany, HasOne } from '@adonisjs/lucid/types/relations'
import type { PlanTier } from '#shared/types/plan'
import type { AiProvider } from '#shared/types/ai'
import type { FleetSize, OrganizationType } from '#shared/types/organization'
import type { CurrencyCode } from '#shared/types/currency'

export default class Organization extends OrganizationSchema {
  /**
   * Jetons de l'API publique v1 (#873) : jetons de service de l'organisation,
   * pas d'un utilisateur. Lus par `ApiTokenService` et le middleware `apiToken`.
   */
  static accessTokens = DbAccessTokensProvider.forModel(Organization, {
    type: API_TOKEN_TYPE,
    prefix: API_TOKEN_PREFIX,
    table: 'auth_access_tokens',
  })

  @column()
  declare plan: PlanTier

  // Business profile declared at signup (#448) — narrowed from the generated
  // `string | null` columns.
  @column()
  declare type: OrganizationType | null

  @column()
  declare fleetSize: FleetSize | null

  // PostgreSQL returns bigInteger columns as strings; cast to number on read
  @column({ consume: (v: unknown) => Number(v) })
  declare storageUsedBytes: number

  // Fournisseur IA actif (BYOK) — null = clé Mistral de l'app + quota de
  // tokens. Les clés elles-mêmes vivent dans `organization_ai_keys`.
  declare aiProvider: AiProvider | null

  /**
   * Politique 2FA (#884) : les membres sans second facteur sont renvoyés vers
   * l'activation une fois `twoFactorGraceEndsAt` passé (`null` = immédiat).
   */
  @column()
  declare requireTwoFactor: boolean

  /**
   * Devise de travail (#627) — défaut des montants sans devise propre et des
   * nouvelles factures / nouveaux tarifs. Narrowed from the generated `string`.
   */
  @column()
  declare currency: CurrencyCode

  @hasMany(() => OrganizationAiKey)
  declare aiKeys: HasMany<typeof OrganizationAiKey>

  @hasMany(() => Port)
  declare ports: HasMany<typeof Port>

  @hasOne(() => Subscription)
  declare subscription: HasOne<typeof Subscription>

  @hasMany(() => OrganizationModule)
  declare modules: HasMany<typeof OrganizationModule>
}
