import {
  ImpersonationReadOnlyError,
  ImpersonationRestrictedPageError,
} from '#exceptions/platform_admin_errors'
import AdminImpersonationService from '#services/admin_impersonation_service'
import { ADMIN_USERS_PATH } from '#shared/constants/admin'
import {
  ADMIN_IMPERSONATION_PATH,
  IMPERSONATION_RESTRICTED_ROUTES,
} from '#shared/constants/impersonation'
import type { PlatformAdminActor } from '#shared/types/admin'
import type {
  ActiveImpersonation,
  ImpersonationEndReason,
  ImpersonationSessionState,
} from '#shared/types/impersonation'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/** Méthodes sans effet : les seules admises pendant une impersonation. */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Routes refusées même en lecture, comparées au nom de la route résolue. */
const RESTRICTED_ROUTES = new Set(IMPERSONATION_RESTRICTED_ROUTES)

/**
 * Impersonation en lecture seule (#1141). Placé **après** les contrôles de
 * session (`revoked_session`, `session_registry`) : ceux-ci s'appliquent à la
 * session de l'admin, qui reste la sienne. Ensuite seulement, le compte visé
 * remplace l'admin dans `ctx.auth`, pour cette requête.
 *
 * Dans l'ordre :
 * 1. l'état n'appartient pas à l'utilisateur de la session (déconnecté, autre
 *    compte) : il est jeté ;
 * 2. l'auteur a perdu le droit admin, ou se déconnecte : fin consignée, la
 *    requête continue en son nom à lui ;
 * 3. délai écoulé : fin consignée, retour à la fiche du compte ;
 * 4. sortie (`DELETE /admin/impersonation`) : la requête reste celle de
 *    l'admin, le contrôleur consigne la fin ;
 * 5. compte devenu inéligible (suspendu, anonymisé, promu admin) : fin ;
 * 6. sinon, substitution, puis refus de toute écriture et des écrans à secret.
 */
@inject()
export default class ImpersonationMiddleware {
  constructor(private impersonationService: AdminImpersonationService) {}

  async handle(ctx: HttpContext, next: NextFn) {
    const state = this.impersonationService.read(ctx.session)
    if (!state) return next()

    const admin = ctx.auth.user
    if (!admin || admin.id !== state.adminUserId) {
      this.impersonationService.forget(ctx.session)
      return next()
    }

    const actor: PlatformAdminActor = { userId: admin.id, ipAddress: ctx.request.ip() }
    const method = ctx.request.method()

    if (!admin.isPlatformAdmin) {
      await this.#end(ctx, state, actor, 'invalidated')
      return next()
    }
    // Déconnexion : elle se fait au nom de l'admin, jamais du compte visé
    // (pas de ligne `auth.logout` dans l'`audit_logs` de son organisation).
    if (method === 'POST' && ctx.route?.pattern === '/logout') {
      await this.#end(ctx, state, actor, 'logout')
      return next()
    }
    if (this.impersonationService.isExpired(state)) {
      await this.#end(ctx, state, actor, 'expired')
      ctx.session.flash('info', ctx.i18n.t('flash.admin.impersonation.expired'))
      return ctx.response
        .redirect()
        .withQs(false)
        .toPath(`${ADMIN_USERS_PATH}/${state.targetUserId}`)
    }
    if (method === 'DELETE' && ctx.route?.pattern === ADMIN_IMPERSONATION_PATH) {
      return next()
    }

    const target = await this.impersonationService.eligibleTarget(state.targetUserId)
    if (!target) {
      await this.#end(ctx, state, actor, 'invalidated')
      ctx.session.flash('error', ctx.i18n.t('flash.admin.impersonation.targetIneligible'))
      return ctx.response
        .redirect()
        .withQs(false)
        .toPath(`${ADMIN_USERS_PATH}/${state.targetUserId}`)
    }

    // Substitution pour cette requête seulement : la session n'est pas touchée.
    ctx.auth.use('web').user = target
    ctx.impersonation = {
      ...state,
      targetEmail: target.email,
      targetFullName: target.fullName,
    }

    if (!READ_METHODS.has(method)) throw new ImpersonationReadOnlyError()
    if (this.#isRestricted(ctx)) throw new ImpersonationRestrictedPageError()

    return next()
  }

  #end(
    ctx: HttpContext,
    state: ImpersonationSessionState,
    actor: PlatformAdminActor,
    reason: ImpersonationEndReason
  ): Promise<void> {
    return this.impersonationService.end(state, actor, reason, ctx.session)
  }

  /**
   * Par la route résolue, pas par l'URL : `/settings/me/export/` mène au même
   * handler que `/settings/me/export` et échappait à un motif de chemin.
   */
  #isRestricted(ctx: HttpContext): boolean {
    const name = ctx.route?.name
    return name !== undefined && RESTRICTED_ROUTES.has(name)
  }
}

declare module '@adonisjs/core/http' {
  export interface HttpContext {
    /** Impersonation en lecture seule en cours (#1141) ; absente sinon. */
    impersonation?: ActiveImpersonation
  }
}
