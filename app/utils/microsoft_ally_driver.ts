import { Oauth2Driver, type RedirectRequest } from '@adonisjs/ally'
import type { AllyUserContract, ApiRequestContract, Oauth2DriverConfig } from '@adonisjs/ally/types'
import type { HttpContext } from '@adonisjs/core/http'
import { parseMicrosoftIdToken } from '#utils/microsoft_id_token'

/**
 * Driver Ally « Microsoft Entra ID » (OIDC v2.0) — #874.
 *
 * `@adonisjs/ally` ne fournit pas de driver Microsoft. Celui-ci réutilise tout
 * `Oauth2Driver` (cookie `state` chiffré, contrôle du state au retour, échange
 * du code) et ne lit l'identité que dans l'ID token : voir
 * `microsoft_id_token.ts` pour la règle de vérification de l'adresse.
 */

export interface MicrosoftDriverConfig extends Oauth2DriverConfig {
  /** `organizations` (défaut), `common`, `consumers` ou un identifiant de locataire. */
  tenant?: string
}

export interface MicrosoftToken {
  token: string
  type: 'bearer'
  idToken: string
  expiresIn?: number
}

export type MicrosoftScopes = 'openid' | 'email' | 'profile'

export class MicrosoftDriver extends Oauth2Driver<MicrosoftToken, MicrosoftScopes> {
  protected authorizeUrl: string
  protected accessTokenUrl: string
  protected codeParamName = 'code'
  protected errorParamName = 'error'
  protected stateCookieName = 'microsoft_oauth_state'
  protected stateParamName = 'state'
  protected scopeParamName = 'scope'
  protected scopesSeparator = ' '

  constructor(
    ctx: HttpContext,
    public config: MicrosoftDriverConfig
  ) {
    super(ctx, config)
    const tenant = encodeURIComponent(config.tenant || 'organizations')
    this.authorizeUrl = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`
    this.accessTokenUrl = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`
    this.loadState()
  }

  protected configureRedirectRequest(request: RedirectRequest<MicrosoftScopes>) {
    request.scopes(['openid', 'email', 'profile'])
    request.param('response_type', 'code')
    request.param('response_mode', 'query')
    request.param('prompt', 'select_account')
  }

  accessDenied(): boolean {
    const error = this.getError()
    return error === 'access_denied' || error === 'consent_required'
  }

  async accessToken(callback?: (request: ApiRequestContract) => void): Promise<MicrosoftToken> {
    const token = await super.accessToken(callback)
    const raw = token as unknown as Record<string, unknown>
    const idToken = typeof raw.id_token === 'string' ? raw.id_token : ''
    return {
      token: token.token,
      type: 'bearer',
      idToken,
      // `@poppinss/oauth-client` a déjà sorti `expires_in` en `expiresIn`.
      expiresIn: token.expiresIn,
    }
  }

  async user(
    callback?: (request: ApiRequestContract) => void
  ): Promise<AllyUserContract<MicrosoftToken>> {
    const token = await this.accessToken(callback)
    const profile = parseMicrosoftIdToken(token.idToken, { clientId: this.config.clientId })
    return {
      id: profile.subject,
      nickName: profile.name ?? '',
      name: profile.name ?? '',
      email: profile.email,
      emailVerificationState: profile.emailVerified ? 'verified' : 'unverified',
      avatarUrl: null,
      token,
      original: null,
    }
  }

  /**
   * Non pris en charge : l'identité vient de l'ID token, jamais d'un jeton
   * d'accès présenté par un tiers.
   */
  async userFromToken(): Promise<never> {
    throw new Error('MicrosoftDriver does not support userFromToken')
  }
}
