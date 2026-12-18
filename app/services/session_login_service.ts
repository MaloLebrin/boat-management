import { AccountSuspendedError } from '#exceptions/auth_errors'
import type User from '#models/user'
import AccountService from '#services/account_service'
import AuditLogService from '#services/audit_log_service'
import TwoFactorService from '#services/two_factor_service'
import UserSessionService from '#services/user_session_service'
import { formatDateLong } from '#shared/helpers/date_format'
import { TWO_FACTOR_SETUP_PATH } from '#shared/constants/two_factor'
import {
  INVITATION_ACCEPT_PATH,
  PENDING_INVITATION_TOKEN_SESSION_KEY,
} from '#shared/constants/auth'
import { stampAuthSession } from '#utils/auth_session'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

/**
 * Ouverture de la session une fois **tous** les facteurs vérifiés (#884) :
 * appelée par `SessionController` (compte sans 2FA) et par
 * `TwoFactorChallengeController` (après le code).
 */
@inject()
export default class SessionLoginService {
  constructor(
    private auditLogService: AuditLogService,
    private twoFactorService: TwoFactorService,
    private userSessionService: UserSessionService,
    private accountService: AccountService
  ) {}

  /**
   * Compte suspendu par un admin plateforme (#1135) : refusé **avant** le
   * second facteur, une fois les identifiants vérifiés (mot de passe ou retour
   * SSO). `complete()` le rappelle, pour qu'aucun chemin n'ouvre de session.
   */
  assertCanLogin(user: Pick<User, 'suspendedAt'>): void {
    if (user.suspendedAt) throw new AccountSuspendedError()
  }

  /**
   * Connecte `user` et rend le chemin où le rediriger : l'activation de la 2FA
   * si la politique de son organisation l'impose déjà, l'invitation qu'il
   * était en train d'accepter (#1112), sinon `null` — le tableau de bord.
   */
  async complete(
    ctx: Pick<HttpContext, 'auth' | 'session' | 'i18n' | 'request'>,
    user: User,
    remember: boolean
  ): Promise<string | null> {
    this.assertCanLogin(user)
    await ctx.auth.use('web').login(user, remember)
    stampAuthSession(ctx.session)
    // Registre des appareils (#885), avec l'alerte « nouvel appareil ».
    await this.userSessionService.open(ctx, user, { notify: true })
    // #451 — filet de sécurité : une session navigateur qui traîne encore un
    // `demoSessionStartedAt` (session démo antérieure) ne doit pas le transmettre
    // au compte réel qui vient de s'authentifier.
    ctx.session.forget('demoSessionStartedAt')
    user.lastLoginAt = DateTime.now()
    await user.save()

    // Rétractation (#886) : se reconnecter pendant le délai annule la
    // suppression du compte demandée.
    if (await this.accountService.cancelDeletion(user)) {
      ctx.session.flash('info', ctx.i18n.t('flash.account.deletionCancelled'))
    }

    if (user.organizationId) {
      await this.auditLogService.log({
        organizationId: user.organizationId,
        userId: user.id,
        action: 'login',
      })
    }

    // Activer la 2FA imposée passe avant tout ; sinon, un invité qui s'est
    // connecté depuis une invitation y revient (#1112).
    const enforcementPath = await this.#twoFactorEnforcementPath(ctx, user)
    if (enforcementPath) return enforcementPath
    return ctx.session.has(PENDING_INVITATION_TOKEN_SESSION_KEY) ? INVITATION_ACCEPT_PATH : null
  }

  /**
   * Politique d'organisation : prévenir dès la connexion, et envoyer
   * directement à l'activation une fois le délai de grâce écoulé.
   */
  async #twoFactorEnforcementPath(
    ctx: Pick<HttpContext, 'session' | 'i18n'>,
    user: User
  ): Promise<string | null> {
    if (user.hasTwoFactorEnabled) return null
    const enforcement = await this.twoFactorService.enforcementFor(user)
    if (!enforcement.required) return null

    if (enforcement.blocked) {
      ctx.session.flash('info', ctx.i18n.t('flash.twoFactor.requiredNow'))
      return TWO_FACTOR_SETUP_PATH
    }
    ctx.session.flash(
      'info',
      ctx.i18n.t('flash.twoFactor.requiredBy', {
        date: formatDateLong(enforcement.graceEndsAt ?? '', ctx.i18n.locale),
      })
    )
    return null
  }
}
