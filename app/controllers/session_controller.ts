import AuditLogService from '#services/audit_log_service'
import DemoService from '#services/demo_service'
import UserService from '#services/user_service'
import SessionLoginService from '#services/session_login_service'
import UserSessionService from '#services/user_session_service'
import SsoService from '#services/sso_service'
import { beginTwoFactorChallenge, clearTwoFactorChallenge } from '#utils/two_factor_challenge'
import { TWO_FACTOR_CHALLENGE_PATH } from '#shared/constants/two_factor'
import { AUTH_SESSION_RECORD_KEY } from '#shared/constants/auth'
import { loginValidator } from '#validators/user'
import type { LoginPageProps } from '#shared/types/sso'
import { loginAccountKey, loginAccountLimiter } from '#start/limiter'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class SessionController {
  constructor(
    private userService: UserService,
    private auditLogService: AuditLogService,
    private demoService: DemoService,
    private sessionLoginService: SessionLoginService,
    private userSessionService: UserSessionService,
    private ssoService: SsoService
  ) {}

  async create({ inertia }: HttpContext) {
    // Boutons SSO (#874) : seulement les fournisseurs dont les clés sont posées.
    const props: LoginPageProps = { ssoProviders: this.ssoService.enabledProviders() }
    return inertia.render('auth/login', props)
  }

  async store({ request, auth, response, session, i18n }: HttpContext) {
    const { email, password, remember } = await request.validateUsing(loginValidator)

    // Compteur **par compte**, en plus du compteur par IP monté sur la route
    // (#767). `penalize` ne décompte que les échecs, remet le compteur à zéro
    // sur une connexion réussie, et court-circuite la vérification des
    // identifiants une fois le plafond atteint.
    const attempt = await loginAccountLimiter().penalize(loginAccountKey(email), () =>
      this.userService.verifyCredentials(email, password)
    )

    if (attempt[0] !== null) {
      // Échec de connexion (#856) : on journalise uniquement si l'e-mail
      // normalisé correspond à un compte rattaché à une organisation. `userId`
      // reste null — la ligne ne doit pas révéler l'existence du compte via
      // l'UI (pas d'auteur), et on n'écrit jamais le mot de passe.
      await this.#logLoginFailed(email)
      // Message volontairement identique quelle que soit l'origine du blocage
      // — compteur par IP ou par compte. Le distinguer ferait du refus un
      // signal sur l'activité visant ce compte.
      session.flash('error', i18n.t('flash.auth.loginRateLimit'))
      return response.redirect().back()
    }

    const user = attempt[1]

    // Compte suspendu (#1135) : refusé après des identifiants valides, avant
    // même le second facteur. `AccountSuspendedError` ramène sur `/login`.
    this.sessionLoginService.assertNotSuspended(user)

    // Double authentification (#884) : le mot de passe ne suffit pas, rien
    // n'est ouvert côté `auth` — seul l'état pré-authentifié est posé, et le
    // remember-me attend le second facteur.
    if (user.hasTwoFactorEnabled) {
      beginTwoFactorChallenge(session, user.id, remember ?? false)
      return response.redirect().toPath(TWO_FACTOR_CHALLENGE_PATH)
    }

    clearTwoFactorChallenge(session)
    const redirectTo = await this.sessionLoginService.complete(
      { auth, session, i18n, request },
      user,
      remember ?? false
    )
    if (redirectTo) return response.redirect().toPath(redirectTo)
    response.redirect().toRoute('dashboard')
  }

  async #logLoginFailed(email: string): Promise<void> {
    const existing = await this.userService.findOrganizationAccountByEmail(email)
    if (!existing?.organizationId) return

    await this.auditLogService.log({
      organizationId: existing.organizationId,
      userId: null,
      action: 'auth.login_failed',
      metadata: { email: existing.email },
    })
  }

  async destroy({ auth, response, session }: HttpContext) {
    const user = auth.user
    const isDemo = user ? this.demoService.isDemoUser(user.email) : false

    if (user?.organizationId && !isDemo) {
      await this.auditLogService.log({
        organizationId: user.organizationId,
        userId: user.id,
        action: 'logout',
      })
    }

    // Registre des appareils (#885) : la ligne est close, gardée pour
    // reconnaître l'appareil à la prochaine connexion.
    await this.userSessionService.end(this.userSessionService.currentId(session))
    session.forget(AUTH_SESSION_RECORD_KEY)
    await auth.use('web').logout()
    // #451 — `auth.logout()` ne vide pas la session : sans cette purge, le compteur
    // de session démo restait posé dans le navigateur et la bannière réapparaissait
    // sur le compte suivant.
    session.forget('demoSessionStartedAt')
    session.forget('simulatorBoat')

    if (isDemo) {
      try {
        await this.demoService.scheduleReset()
      } catch (err) {
        logger.warn({ err }, 'DemoService: failed to schedule reset after demo logout')
      }
    }

    response.redirect().toRoute('session.create')
  }
}
