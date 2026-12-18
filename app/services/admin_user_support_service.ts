import {
  AdminCannotSuspendPlatformAdminError,
  AdminCannotSuspendSelfError,
  AdminUserAlreadySuspendedError,
  AdminUserAnonymizedError,
  AdminUserEmailAlreadyVerifiedError,
  AdminUserNotFoundError,
  AdminUserNotSuspendedError,
} from '#exceptions/platform_admin_errors'
import User from '#models/user'
import EmailVerificationService from '#services/email_verification_service'
import PasswordResetService from '#services/password_reset_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { DEMO_EMAIL } from '#shared/constants/demo'
import type {
  PlatformAdminActionType,
  PlatformAdminActionValue,
  PlatformAdminActor,
} from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

/**
 * Actions de support sur un compte, fiche `/admin/users/:id` (#1135).
 *
 * Chaque action relit le compte **dans sa transaction**, verrouillé, applique
 * les garde-fous, écrit, puis se consigne au journal par
 * `PlatformAdminActionService.record()` dans cette même transaction : une
 * action sans trace n'est jamais validée. Pour les e-mails, l'envoi est mis en
 * file dans la transaction, après l'entrée du journal ; s'il échoue, l'entrée
 * disparaît avec elle.
 *
 * Garde-fous communs : compte démo introuvable (404, comme la fiche), compte
 * anonymisé refusé. La suspension refuse en plus soi-même et tout autre admin
 * plateforme : on retire d'abord le droit avec `admin:grant --revoke`.
 *
 * Rien de ceci ne passe par `audit_logs`, que les clients lisent.
 */
@inject()
export default class AdminUserSupportService {
  constructor(
    private passwordResetService: PasswordResetService,
    private emailVerificationService: EmailVerificationService,
    private platformAdminActionService: PlatformAdminActionService
  ) {}

  /** Coupe sessions, remember-me et date `sessions_valid_after`. */
  async revokeAccess(userId: number, actor: PlatformAdminActor): Promise<void> {
    await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      await this.passwordResetService.revokeAllAccess(user, null, trx)
      await this.#record(actor, user, 'userAccessRevoked', null, null, trx)
    })
    this.#log('access revoked', userId, actor)
  }

  /** Renvoie le lien de vérification, seulement si l'adresse ne l'est pas encore. */
  async resendVerificationEmail(userId: number, actor: PlatformAdminActor): Promise<void> {
    await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      if (user.emailVerifiedAt !== null) throw new AdminUserEmailAlreadyVerifiedError()
      await this.#record(actor, user, 'userVerificationEmailSent', null, user.email, trx)
      const sent = await this.emailVerificationService.sendLink(user.email)
      if (!sent) throw new AdminUserEmailAlreadyVerifiedError()
    })
    this.#log('verification email sent', userId, actor)
  }

  /** Envoie un lien de réinitialisation : le lien part par e-mail, l'admin ne le voit jamais. */
  async sendPasswordReset(userId: number, actor: PlatformAdminActor): Promise<void> {
    await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      await this.#record(actor, user, 'userPasswordResetSent', null, user.email, trx)
      const sent = await this.passwordResetService.sendResetLink(user.email)
      if (!sent) throw new AdminUserNotFoundError()
    })
    this.#log('password reset sent', userId, actor)
  }

  /** Suspend le compte et coupe tous ses accès. */
  async suspend(userId: number, actor: PlatformAdminActor): Promise<void> {
    await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      if (user.id === actor.userId) throw new AdminCannotSuspendSelfError()
      if (user.isPlatformAdmin) throw new AdminCannotSuspendPlatformAdminError()
      if (user.isSuspended) throw new AdminUserAlreadySuspendedError()

      const suspendedAt = DateTime.now()
      user.suspendedAt = suspendedAt
      // Enregistre aussi `suspended_at`, dans la transaction.
      await this.passwordResetService.revokeAllAccess(user, null, trx)
      await this.#record(actor, user, 'userSuspended', null, suspendedAt.toISO(), trx)
    })
    this.#log('suspended', userId, actor)
  }

  /** Réactive le compte : il peut de nouveau se connecter, rien d'autre ne change. */
  async unsuspend(userId: number, actor: PlatformAdminActor): Promise<void> {
    await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      const before = user.suspendedAt
      if (!before) throw new AdminUserNotSuspendedError()

      user.suspendedAt = null
      user.useTransaction(trx)
      await user.save()
      await this.#record(actor, user, 'userUnsuspended', before.toISO(), null, trx)
    })
    this.#log('unsuspended', userId, actor)
  }

  /**
   * Le compte cible, verrouillé jusqu'à la fin de la transaction : deux clics
   * concurrents ne suspendent pas deux fois.
   *
   * `FOR NO KEY UPDATE` et non `FOR UPDATE` : les services appelés pendant la
   * transaction écrivent, sur leur propre connexion, des lignes qui
   * référencent ce compte (`audit_logs` de la demande de réinitialisation…).
   * Leur clé étrangère prend un `FOR KEY SHARE` sur la ligne, que `FOR UPDATE`
   * bloquerait jusqu'à la fin d'une transaction qui les attend.
   */
  async #lockTarget(userId: number, trx: TransactionClientContract): Promise<User> {
    const query = User.query({ client: trx }).where('id', userId).whereNot('email', DEMO_EMAIL)
    query.knexQuery.forNoKeyUpdate()
    const user = await query.first()
    if (!user) throw new AdminUserNotFoundError()
    if (user.anonymizedAt !== null) throw new AdminUserAnonymizedError()
    return user
  }

  #record(
    actor: PlatformAdminActor,
    user: User,
    action: PlatformAdminActionType,
    before: PlatformAdminActionValue,
    after: PlatformAdminActionValue,
    trx: TransactionClientContract
  ): Promise<void> {
    return this.platformAdminActionService.record(
      actor,
      {
        action,
        targetType: 'user',
        targetId: String(user.id),
        organizationId: null,
        metadata: { before, after },
      },
      trx
    )
  }

  #log(event: string, userId: number, actor: PlatformAdminActor): void {
    logger.info({ userId, adminUserId: actor.userId }, `AdminUserSupportService: ${event}`)
  }
}
