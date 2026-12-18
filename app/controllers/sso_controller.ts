import SessionLoginService from '#services/session_login_service'
import SsoDriverResolver from '#services/sso_driver_resolver'
import SsoService from '#services/sso_service'
import { beginTwoFactorChallenge, clearTwoFactorChallenge } from '#utils/two_factor_challenge'
import { TWO_FACTOR_CHALLENGE_PATH } from '#shared/constants/two_factor'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { SsoCompletedLogin } from '#shared/types/sso'

/**
 * Connexion SSO OIDC « Google / Microsoft » (#874, étape 1).
 *
 * Aucun `catch` : `SsoService` lève des `DomainError` que le handler global
 * traduit en flash + retour sur `/login`.
 */
@inject()
export default class SsoController {
  constructor(
    private ssoService: SsoService,
    private driverResolver: SsoDriverResolver,
    private sessionLoginService: SessionLoginService
  ) {}

  /** Aller vers l'IdP : pose le cookie `state` chiffré et redirige. */
  async redirect(ctx: HttpContext) {
    const provider = this.ssoService.assertProvider(ctx.params.provider)
    await this.driverResolver.redirect(ctx, provider)
  }

  /** Retour de l'IdP : state, e-mail vérifié, plan, puis ouverture de session. */
  async callback(ctx: HttpContext) {
    const { auth, session, i18n, request, response } = ctx
    const provider = this.ssoService.assertProvider(ctx.params.provider)
    const profile = await this.ssoService.readProfile(
      provider,
      this.driverResolver.callbackDriver(ctx, provider)
    )
    const { user, resolution } = await this.ssoService.resolveUser(profile)
    const login: SsoCompletedLogin = { provider, subject: profile.subject, resolution }
    this.sessionLoginService.assertCanLogin(user)

    // Un compte qui a activé la 2FA FleetAi (#884) la garde : l'IdP ne dit pas
    // si un second facteur a été demandé chez lui.
    // `withQs(false)` partout : `code` et `state` du callback ne doivent pas
    // être recopiés dans l'URL suivante (`forwardQueryString` est global).
    if (user.hasTwoFactorEnabled) {
      // `auth.sso_login` attend le code : journalisé par le second facteur.
      beginTwoFactorChallenge(session, user.id, false, login)
      return response.redirect().withQs(false).toPath(TWO_FACTOR_CHALLENGE_PATH)
    }

    clearTwoFactorChallenge(session)
    const redirectTo = await this.sessionLoginService.complete(
      { auth, session, i18n, request },
      user,
      false
    )
    await this.ssoService.recordLogin(user, login)
    if (redirectTo) return response.redirect().withQs(false).toPath(redirectTo)
    return response.redirect().withQs(false).toRoute('dashboard')
  }
}
