import {
  AdminCannotDeletePlatformAdminError,
  AdminCannotDeleteSelfError,
  AdminCannotSuspendPlatformAdminError,
  AdminCannotSuspendSelfError,
  AdminUserAlreadySuspendedError,
  AdminUserAnonymizedError,
  AdminUserDeletionAlreadyRequestedError,
  AdminUserDeletionConfirmationMismatchError,
  AdminUserDeletionNotRequestedError,
  AdminUserEmailAlreadyVerifiedError,
  AdminUserLastAdminError,
  AdminUserNotFoundError,
  AdminUserNotSuspendedError,
} from '#exceptions/platform_admin_errors'
import User from '#models/user'
import AccountService from '#services/account_service'
import ApiTokenService from '#services/api_token_service'
import EmailVerificationService from '#services/email_verification_service'
import PasswordResetService from '#services/password_reset_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { DEMO_EMAIL } from '#shared/constants/demo'
import { isPgIntegerId } from '#shared/helpers/query'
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
 * action sans trace n'est jamais validée.
 *
 * Les e-mails ne sont **pas** transactionnels : le jeton est écrit et l'envoi
 * mis en file sur une autre connexion, après l'entrée du journal. Si cet envoi
 * échoue, la transaction est annulée et l'entrée disparaît (un jeton orphelin
 * peut rester, sans effet : il ne part nulle part et expire). Si c'est le
 * commit qui échoue après l'envoi, l'e-mail est parti sans entrée : cas
 * accepté, la panne de base serait de toute façon visible.
 *
 * « Tous les accès » comprend les jetons de l'API publique que le compte a
 * créés : ils appartiennent à l'organisation, mais un compte compromis ou
 * suspendu ne doit pas garder par eux un accès à ses données.
 *
 * Garde-fous communs : compte démo introuvable (404, comme la fiche), compte
 * anonymisé refusé. La suspension refuse en plus soi-même et tout autre admin
 * plateforme : on retire d'abord le droit avec `admin:grant --revoke`.
 *
 * La demande de suppression (#1139) reprend le parcours du libre-service
 * d'`AccountService` : même rétractation, mêmes coupures, même e-mail, même
 * anonymisation par `PurgeDeletedAccounts` — pas de second chemin.
 *
 * Rien de ceci ne passe par `audit_logs`, que les clients lisent.
 */
@inject()
export default class AdminUserSupportService {
  constructor(
    private passwordResetService: PasswordResetService,
    private emailVerificationService: EmailVerificationService,
    private apiTokenService: ApiTokenService,
    private platformAdminActionService: PlatformAdminActionService,
    private accountService: AccountService
  ) {}

  /** Coupe sessions, remember-me, `sessions_valid_after` et jetons API créés par le compte. */
  async revokeAccess(userId: number, actor: PlatformAdminActor): Promise<void> {
    const apiTokens = await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      const revoked = await this.#revokeAll(user, trx)
      await this.#record(actor, user, 'userAccessRevoked', null, null, trx)
      return revoked
    })
    this.#log('access revoked', userId, actor, apiTokens)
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
      // Geste du back-office : pas de ligne `auth.reset_requested` dans
      // `audit_logs`, que l'organisation lit — le journal admin la remplace.
      const sent = await this.passwordResetService.sendResetLink(user.email, { audit: false })
      if (!sent) throw new AdminUserNotFoundError()
    })
    this.#log('password reset sent', userId, actor)
  }

  /** Suspend le compte et coupe tous ses accès. */
  async suspend(userId: number, actor: PlatformAdminActor): Promise<void> {
    const apiTokens = await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      if (user.id === actor.userId) throw new AdminCannotSuspendSelfError()
      if (user.isPlatformAdmin) throw new AdminCannotSuspendPlatformAdminError()
      if (user.isSuspended) throw new AdminUserAlreadySuspendedError()

      const suspendedAt = DateTime.now()
      user.suspendedAt = suspendedAt
      // `#revokeAll` enregistre aussi `suspended_at`, dans la transaction.
      const revoked = await this.#revokeAll(user, trx)
      await this.#record(actor, user, 'userSuspended', null, suspendedAt.toISO(), trx)
      return revoked
    })
    this.#log('suspended', userId, actor, apiTokens)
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
   * Demande la suppression du compte (#1139), confirmée par la ressaisie de
   * son e-mail. Mêmes effets que le libre-service : accès coupés, e-mail de
   * rétractation, anonymisation au terme d'`ACCOUNT_DELETION_GRACE_DAYS` ;
   * une reconnexion de l'utilisateur avant ce terme l'annule. Refusée sur
   * soi-même, un admin plateforme, le seul admin d'une organisation active.
   * Rend la date d'effet.
   */
  async requestDeletion(
    userId: number,
    confirmEmail: string,
    actor: PlatformAdminActor
  ): Promise<DateTime> {
    const purgeAt = await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      if (user.id === actor.userId) throw new AdminCannotDeleteSelfError()
      if (user.isPlatformAdmin) throw new AdminCannotDeletePlatformAdminError()
      if (user.deletionRequestedAt !== null) throw new AdminUserDeletionAlreadyRequestedError()
      if (confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
        throw new AdminUserDeletionConfirmationMismatchError()
      }
      const lastAdminOf = await this.accountService.lastAdminOfActive(user.id, trx)
      if (lastAdminOf.length > 0) throw new AdminUserLastAdminError(lastAdminOf)

      const scheduledFor = await this.accountService.scheduleDeletion(user, trx)
      await this.#record(actor, user, 'userDeletionRequested', null, scheduledFor.toISO(), trx)
      // Même e-mail que le libre-service, mis en file sur une autre connexion :
      // s'il échoue, la demande et son entrée au journal sont annulées.
      await this.accountService.notifyDeletionScheduled(user, scheduledFor)
      return scheduledFor
    })
    this.#log('deletion requested', userId, actor)
    return purgeAt
  }

  /**
   * Annule une demande de suppression en cours (#1139), quelle qu'en soit
   * l'origine (libre-service ou back-office). Les accès coupés ne sont pas
   * rouverts : l'utilisateur se reconnecte.
   */
  async cancelDeletion(userId: number, actor: PlatformAdminActor): Promise<void> {
    await db.transaction(async (trx) => {
      const user = await this.#lockTarget(userId, trx)
      if (user.id === actor.userId) throw new AdminCannotDeleteSelfError()
      if (user.isPlatformAdmin) throw new AdminCannotDeletePlatformAdminError()
      const requestedAt = user.deletionRequestedAt
      if (requestedAt === null) throw new AdminUserDeletionNotRequestedError()

      user.deletionRequestedAt = null
      user.useTransaction(trx)
      await user.save()
      const scheduledFor = this.accountService.purgeDateOf(requestedAt).toISO()
      await this.#record(actor, user, 'userDeletionCancelled', scheduledFor, null, trx)
    })
    this.#log('deletion cancelled', userId, actor)
  }

  /**
   * Le compte cible, verrouillé jusqu'à la fin de la transaction : deux clics
   * concurrents ne suspendent pas deux fois.
   *
   * `FOR NO KEY UPDATE` et non `FOR UPDATE` : c'est le verrou que prend une
   * mise à jour qui ne touche pas la clé, et il laisse passer le `FOR KEY
   * SHARE` des insertions qui référencent ce compte (`audit_logs`,
   * `user_sessions`…), qu'elles viennent d'une autre requête ou d'un service
   * appelé ici sur sa propre connexion. `FOR UPDATE` les bloquerait jusqu'au
   * commit — et indéfiniment si cette transaction les attend.
   */
  async #lockTarget(userId: number, trx: TransactionClientContract): Promise<User> {
    if (!isPgIntegerId(userId)) throw new AdminUserNotFoundError()
    const query = User.query({ client: trx }).where('id', userId).whereNot('email', DEMO_EMAIL)
    query.knexQuery.forNoKeyUpdate()
    const user = await query.first()
    if (!user) throw new AdminUserNotFoundError()
    if (user.anonymizedAt !== null) throw new AdminUserAnonymizedError()
    return user
  }

  /** Sessions, remember-me, `sessions_valid_after` et jetons API créés par le compte. */
  async #revokeAll(user: User, trx: TransactionClientContract): Promise<number> {
    await this.passwordResetService.revokeAllAccess(user, null, trx)
    return this.apiTokenService.revokeAllCreatedBy(user.id, trx)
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

  #log(event: string, userId: number, actor: PlatformAdminActor, apiTokensRevoked?: number): void {
    logger.info(
      { userId, adminUserId: actor.userId, apiTokensRevoked },
      `AdminUserSupportService: ${event}`
    )
  }
}
