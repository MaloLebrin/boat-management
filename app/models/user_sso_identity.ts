import { UserSsoIdentitySchema } from '#database/schema'
import User from '#models/user'
import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { SsoProvider } from '#shared/types/sso'

/**
 * Identité SSO (Google / Microsoft) liée à un compte FleetAi (#874).
 * Retrouvée par `(provider, subject)` aux connexions suivantes.
 */
export default class UserSsoIdentity extends UserSsoIdentitySchema {
  static table = 'user_sso_identities'

  @column()
  declare provider: SsoProvider

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
