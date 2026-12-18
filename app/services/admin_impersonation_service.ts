import {
  AdminCannotImpersonatePlatformAdminError,
  AdminImpersonationAlreadyActiveError,
  AdminImpersonationNotActiveError,
  AdminImpersonationRequiresTwoFactorError,
  AdminImpersonationTargetSuspendedError,
  AdminUserAnonymizedError,
  AdminUserNotFoundError,
} from '#exceptions/platform_admin_errors'
import type { DomainError } from '#exceptions/domain_error'
import User from '#models/user'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import { DEMO_EMAIL } from '#shared/constants/demo'
import {
  IMPERSONATION_DURATION_MINUTES,
  IMPERSONATION_SESSION_KEY,
} from '#shared/constants/impersonation'
import { isPgIntegerId } from '#shared/helpers/query'
import type { PlatformAdminActor } from '#shared/types/admin'
import type { ImpersonationEndReason, ImpersonationSessionState } from '#shared/types/impersonation'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

type SessionStore = HttpContext['session']

/**
 * Impersonation **en lecture seule** d'un compte par un admin plateforme
 * (#1141), depuis la fiche `/admin/users/:id`.
 *
 * La session reste celle de l'admin : aucune connexion n'est ouverte au nom du
 * compte visé (pas de `auth.login`, pas de remember-me, pas de ligne
 * `user_sessions`, pas de `last_login_at`). Seul un état est rangé dans la
 * session de l'admin ; `ImpersonationMiddleware` substitue le compte en
 * mémoire, requête par requête, et refuse toute écriture.
 *
 * Début et fin sont consignés au journal plateforme par
 * `PlatformAdminActionService.record()`. Rien ne part dans `audit_logs`, que
 * les clients lisent, et l'utilisateur n'est pas notifié (décision produit).
 *
 * Cibles refusées : compte démo (introuvable, comme la fiche), anonymisé,
 * suspendu, et tout admin plateforme — soi-même compris. L'admin doit avoir
 * sa propre 2FA active.
 */
@inject()
export default class AdminImpersonationService {
  constructor(private platformAdminActionService: PlatformAdminActionService) {}

  /** État rangé en session, ou `null` s'il est absent ou mal formé. */
  read(session: SessionStore): ImpersonationSessionState | null {
    const raw: unknown = session.get(IMPERSONATION_SESSION_KEY)
    if (typeof raw !== 'object' || raw === null) return null
    const state = raw as Partial<ImpersonationSessionState>
    if (
      typeof state.adminUserId !== 'number' ||
      typeof state.targetUserId !== 'number' ||
      typeof state.startedAt !== 'string' ||
      typeof state.expiresAt !== 'string'
    ) {
      return null
    }
    return {
      adminUserId: state.adminUserId,
      targetUserId: state.targetUserId,
      startedAt: state.startedAt,
      expiresAt: state.expiresAt,
    }
  }

  /** Jette l'état sans rien consigner : il n'appartient pas à l'utilisateur de la session. */
  forget(session: SessionStore): void {
    session.forget(IMPERSONATION_SESSION_KEY)
  }

  /**
   * Ouvre l'impersonation : garde-fous, entrée au journal dans la transaction,
   * puis état en session. Rend l'état posé.
   */
  async start(
    targetUserId: number,
    admin: User,
    actor: PlatformAdminActor,
    session: SessionStore
  ): Promise<ImpersonationSessionState> {
    if (this.read(session) !== null) throw new AdminImpersonationAlreadyActiveError()
    if (!admin.hasTwoFactorEnabled) throw new AdminImpersonationRequiresTwoFactorError()

    const state = await db.transaction(async (trx) => {
      const target = await this.#findTarget(targetUserId, trx)
      if (!target) throw new AdminUserNotFoundError()
      const refusal = this.#refusal(target)
      if (refusal) throw refusal

      const startedAt = DateTime.now()
      const expiresAt = startedAt.plus({ minutes: IMPERSONATION_DURATION_MINUTES })
      const started: ImpersonationSessionState = {
        adminUserId: admin.id,
        targetUserId: target.id,
        startedAt: startedAt.toISO() ?? '',
        expiresAt: expiresAt.toISO() ?? '',
      }
      await this.#record(actor, target.id, 'userImpersonationStarted', null, started.expiresAt, trx)
      return started
    })

    session.put(IMPERSONATION_SESSION_KEY, state)
    logger.info(
      { adminUserId: admin.id, userId: state.targetUserId, expiresAt: state.expiresAt },
      'AdminImpersonationService: started'
    )
    return state
  }

  /** Sortie par le bandeau : la session admin reprend. Rend l'id du compte quitté. */
  async stop(actor: PlatformAdminActor, session: SessionStore): Promise<number> {
    const state = this.read(session)
    if (!state || state.adminUserId !== actor.userId) {
      this.forget(session)
      throw new AdminImpersonationNotActiveError()
    }
    await this.end(state, actor, 'exited', session)
    return state.targetUserId
  }

  /**
   * Ferme l'impersonation : la clé de session disparaît, la fin est consignée
   * **une seule fois**. Deux requêtes parties en même temps après l'échéance
   * (deux onglets) portent le même état : un verrou consultatif de
   * transaction, propre à cette impersonation (auteur, compte, début), les
   * sérialise, et la seconde trouve l'entrée de la première.
   */
  async end(
    state: ImpersonationSessionState,
    actor: PlatformAdminActor,
    reason: ImpersonationEndReason,
    session: SessionStore
  ): Promise<void> {
    this.forget(session)
    const recorded = await db.transaction(async (trx) => {
      await trx.rawQuery('SELECT pg_advisory_xact_lock(hashtext(?))', [
        `impersonation:${state.adminUserId}:${state.targetUserId}:${state.startedAt}`,
      ])
      const already = await trx
        .from('platform_admin_actions')
        .where('action', 'userImpersonationEnded')
        .where('admin_user_id', state.adminUserId)
        .where('target_id', String(state.targetUserId))
        .whereRaw("metadata->>'before' = ?", [state.startedAt])
        .select('id')
        .first()
      if (already) return false
      await this.#record(
        actor,
        state.targetUserId,
        'userImpersonationEnded',
        state.startedAt,
        reason,
        trx
      )
      return true
    })
    if (!recorded) return
    logger.info(
      { adminUserId: actor.userId, userId: state.targetUserId, reason },
      'AdminImpersonationService: ended'
    )
  }

  isExpired(state: ImpersonationSessionState, now: DateTime = DateTime.now()): boolean {
    const expiresAt = DateTime.fromISO(state.expiresAt)
    return !expiresAt.isValid || expiresAt <= now
  }

  /**
   * Le compte visé, relu à chaque requête : `null` s'il a disparu ou est
   * devenu inéligible depuis le début (suspendu, anonymisé, promu admin).
   */
  async eligibleTarget(targetUserId: number): Promise<User | null> {
    const target = await this.#findTarget(targetUserId)
    if (!target || this.#refusal(target)) return null
    return target
  }

  #findTarget(userId: number, trx?: TransactionClientContract): Promise<User | null> {
    if (!isPgIntegerId(userId)) return Promise.resolve(null)
    return User.query(trx ? { client: trx } : {})
      .where('id', userId)
      .whereNot('email', DEMO_EMAIL)
      .first()
  }

  #refusal(target: User): DomainError | null {
    if (target.anonymizedAt !== null) return new AdminUserAnonymizedError()
    if (target.isSuspended) return new AdminImpersonationTargetSuspendedError()
    if (target.isPlatformAdmin) return new AdminCannotImpersonatePlatformAdminError()
    return null
  }

  #record(
    actor: PlatformAdminActor,
    targetUserId: number,
    action: 'userImpersonationStarted' | 'userImpersonationEnded',
    before: string | null,
    after: string,
    trx: TransactionClientContract
  ): Promise<void> {
    return this.platformAdminActionService.record(
      actor,
      {
        action,
        targetType: 'user',
        targetId: String(targetUserId),
        organizationId: null,
        metadata: { before, after },
      },
      trx
    )
  }
}
