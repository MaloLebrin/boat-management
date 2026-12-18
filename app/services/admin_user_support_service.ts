import {
  AdminCannotSuspendPlatformAdminError,
  AdminCannotTargetSelfError,
  AdminUserAnonymizedError,
  AdminUserEmailAlreadyVerifiedError,
  AdminUserNotFoundError,
} from '#exceptions/platform_admin_errors'
import User from '#models/user'
import EmailQueueService from '#services/email_queue_service'
import EmailVerificationService from '#services/email_verification_service'
import PasswordResetService from '#services/password_reset_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import UserSessionService from '#services/user_session_service'
import { DEMO_EMAIL } from '#shared/constants/demo'
import type {
  PlatformAdminActionMetadata,
  PlatformAdminActionType,
  PlatformAdminActor,
} from '#shared/types/admin'
import env from '#start/env'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

const NO_CHANGE: PlatformAdminActionMetadata = { before: null, after: null }

/**
 * Actions de support d'un admin plateforme sur un compte (#1135) : couper ses
 * accès, lui renvoyer un e-mail, le suspendre.
 *
 * Chaque action est consignée par `PlatformAdminActionService.record()` dans
 * une transaction ouverte **avant** l'action : si l'action échoue, l'entrée
 * du journal est annulée avec elle ; si le journal échoue, rien n'est fait.
 * Les écritures des services réutilisés (jetons, remember-me) n'ont pas de
 * transaction à elles : elles s'exécutent dans le rappel, avant le commit.
 *
 * Le compte démo reste introuvable (404, comme la fiche) et un compte
 * anonymisé n'accepte aucune action.
 */
@inject()
export default class AdminUserSupportService {
  constructor(
    private platformAdminActionService: PlatformAdminActionService,
    private passwordResetService: PasswordResetService,
    private emailVerificationService: EmailVerificationService,
    private emailQueue: EmailQueueService,
    private userSessionService: UserSessionService
  ) {}

  /** Sessions, remember-me et `sessionsValidAfter` : le compte doit se reconnecter. */
  async revokeAccess(userId: number, actor: PlatformAdminActor): Promise<void> {
    const user = await this.#findActionable(userId)
    this.#assertNotSelf(user, actor)
    const active = await this.userSessionService.listActive(user.id, null)

    await this.#recorded(
      actor,
      user,
      'userAccessRevoked',
      { before: active.length, after: 0 },
      async () => {
        await this.passwordResetService.revokeAllAccess(user)
      }
    )
  }

  /** Nouveau lien de vérification ; le précédent devient caduc. */
  async sendVerificationEmail(userId: number, actor: PlatformAdminActor): Promise<void> {
    const user = await this.#findActionable(userId)
    if (user.emailVerifiedAt !== null) throw new AdminUserEmailAlreadyVerifiedError()

    await this.#recorded(actor, user, 'userVerificationEmailSent', NO_CHANGE, async () => {
      const token = await this.emailVerificationService.createToken(user.email)
      if (token === null) throw new AdminUserEmailAlreadyVerifiedError()
      await this.emailQueue.sendEmailVerification({
        to: user.email,
        verificationUrl: `${env.get('APP_URL')}/verify-email/confirm?token=${token}`,
      })
    })
  }

  /** Lien de réinitialisation envoyé au titulaire : l'admin ne le voit jamais. */
  async sendPasswordReset(userId: number, actor: PlatformAdminActor): Promise<void> {
    const user = await this.#findActionable(userId)

    await this.#recorded(actor, user, 'userPasswordResetSent', NO_CHANGE, async () => {
      const token = await this.passwordResetService.createToken(user.email)
      if (token === null) throw new AdminUserNotFoundError()
      await this.emailQueue.sendPasswordReset({
        to: user.email,
        resetUrl: `${env.get('APP_URL')}/reset-password?token=${token}`,
      })
    })
  }

  /**
   * Suspend le compte et coupe tous ses accès. Sans effet sur un compte déjà
   * suspendu : un double envoi ne laisse pas deux entrées au journal.
   */
  async suspend(userId: number, actor: PlatformAdminActor): Promise<void> {
    const user = await this.#findActionable(userId)
    this.#assertNotSelf(user, actor)
    if (user.isPlatformAdmin) throw new AdminCannotSuspendPlatformAdminError()
    if (user.suspendedAt) return

    await this.#recorded(
      actor,
      user,
      'userSuspended',
      { before: false, after: true },
      async (trx) => {
        user.useTransaction(trx)
        user.suspendedAt = DateTime.now()
        await this.passwordResetService.revokeAllAccess(user)
      }
    )
  }

  /** Lève la suspension ; sans effet sur un compte qui ne l'est pas. */
  async unsuspend(userId: number, actor: PlatformAdminActor): Promise<void> {
    const user = await this.#findActionable(userId)
    if (!user.suspendedAt) return

    await this.#recorded(
      actor,
      user,
      'userUnsuspended',
      { before: true, after: false },
      async (trx) => {
        user.useTransaction(trx)
        user.suspendedAt = null
        await user.save()
      }
    )
  }

  async #findActionable(userId: number): Promise<User> {
    const user = await User.query().where('id', userId).whereNot('email', DEMO_EMAIL).first()
    if (!user) throw new AdminUserNotFoundError()
    if (user.anonymizedAt !== null) throw new AdminUserAnonymizedError()
    return user
  }

  #assertNotSelf(user: User, actor: PlatformAdminActor): void {
    if (user.id === actor.userId) throw new AdminCannotTargetSelfError()
  }

  async #recorded(
    actor: PlatformAdminActor,
    user: User,
    action: PlatformAdminActionType,
    metadata: PlatformAdminActionMetadata,
    perform: (trx: TransactionClientContract) => Promise<void>
  ): Promise<void> {
    await db.transaction(async (trx) => {
      await this.platformAdminActionService.record(
        actor,
        { action, targetType: 'user', targetId: String(user.id), organizationId: null, metadata },
        trx
      )
      await perform(trx)
    })
  }
}
