import OrganizationService from '#services/organization_service'
import BoatPolicy from '#policies/boat_policy'
import MaintenancePolicy from '#policies/maintenance_policy'
import AiAnalysisService from '#services/ai_analysis_service'
import AiQueueService from '#services/ai_queue_service'
import BoatEngineDiagnosticService from '#services/boat_engine_diagnostic_service'
import { BoatEquipmentNotFoundError } from '#exceptions/boat_errors'
import { EngineNotDiagnosticEligibleError } from '#exceptions/diagnostic_errors'
import AiSuggestionContextService from '#services/ai_suggestion_context_service'
import BoatHullService from '#services/boat_hull_service'
import { BoatNotFoundError } from '#exceptions/boat_errors'
import AiFleetContextService from '#services/ai_fleet_context_service'
import QuotaService from '#services/quota_service'
import { AiInvalidResponseError, AiProviderTimeoutError } from '#exceptions/ai_errors'
import { QuotaExceededError, quotaFlashKey } from '#exceptions/quota_errors'
import { aiChatValidator, engineDiagnosisValidator } from '#validators/ai'
import { formatDateLong } from '#shared/helpers/date_format'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { AiSuggestionsRefresh } from '#shared/types/ai'
import { errors as bouncerErrors } from '@adonisjs/bouncer'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class AiController {
  constructor(
    private aiQueueService: AiQueueService,
    private fleetContextService: AiFleetContextService,
    private aiAnalysisService: AiAnalysisService,
    private boatService: BoatHullService,
    private suggestionContextService: AiSuggestionContextService,
    private quotaService: QuotaService,
    private diagnosticService: BoatEngineDiagnosticService,
    private organizationService: OrganizationService
  ) {}

  async chat({ request, response, auth, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    await this.organizationService.loadForUser(user)
    this.quotaService.assertCanUseAI(user.organization)

    const { messages } = await request.validateUsing(aiChatValidator)

    await this.aiQueueService.enqueueChat({
      userId: user.id,
      organizationId: user.organization.id,
      messages,
    })

    session.flash('info', i18n.t('flash.ai.chatQueued'))
    return response.redirect().back()
  }

  async fleetAnalysis({ response, auth, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    // Synthèse de toute la flotte (bateaux, maintenance, ports) : `boats.view`,
    // vérifié avant le quota pour qu'un rôle refusé ne consomme rien (#900).
    await bouncer.with(BoatPolicy).authorize('view')

    await this.organizationService.loadForUser(user)
    this.quotaService.assertCanUseAI(user.organization)

    try {
      const input = await this.fleetContextService.buildFleetInput(user)
      const { reusedFrom } = await this.aiAnalysisService.refreshFleetAnalysis(
        user.id,
        user.organization,
        input,
        toAppLocale(i18n.locale)
      )
      // Une liste vide (#1345) n'appelle aucun flash ici : le panneau du
      // tableau de bord distingue déjà « aucune suggestion » de « pas d'analyse ».
      // Une analyse réutilisée (#1346), elle, doit se dire : rien d'autre ne
      // change à l'écran.
      if (reusedFrom) this.#flashReused({ session, i18n }, reusedFrom)
    } catch (error) {
      if (error instanceof QuotaExceededError) {
        session.flash('error', i18n.t(quotaFlashKey(error)))
      } else if (error instanceof AiProviderTimeoutError) {
        session.flash('error', i18n.t('flash.ai.timeout'))
      } else {
        session.flash('error', i18n.t('flash.ai.analysisError'))
      }
    }

    return response.redirect('/')
  }

  async boatSuggestions({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    const boatId = Number(params.id)

    // Rôle avant plan, comme `fleetAnalysis` : un rôle refusé reçoit « accès
    // refusé », pas « quota » (#1195). Le bateau est revérifié une fois chargé.
    await bouncer.with(BoatPolicy).authorize('view')

    await this.organizationService.loadForUser(user)
    this.quotaService.assertCanUseAI(user.organization)

    try {
      const boat = await this.boatService.getForUserOrFail(user, boatId)
      await bouncer.with(BoatPolicy).authorize('view', boat)

      // Contexte construit par le service partagé avec le job planifié : les
      // deux chemins produisent le même input, donc le même `contextHash`.
      const input = await this.suggestionContextService.buildBoatInput(boat.id)

      const refresh = await this.aiAnalysisService.refreshBoatSuggestions(
        user.id,
        boat.id,
        user.organization,
        input,
        toAppLocale(i18n.locale)
      )
      // Liste vide = réponse valide (#1345). La prop différée porte l'absence
      // d'analyse par `[]` (#478) : sans ce message, le panneau reviendrait à
      // son état « aucune analyse » sans rien dire.
      this.#flashRefresh({ session, i18n }, refresh)
    } catch (error) {
      if (error instanceof BoatNotFoundError) {
        // no flash — boat not found is handled silently
      } else if (error instanceof QuotaExceededError) {
        session.flash('error', i18n.t(quotaFlashKey(error)))
      } else if (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE) {
        throw error
      } else if (error instanceof AiProviderTimeoutError) {
        session.flash('error', i18n.t('flash.ai.timeout'))
      } else {
        session.flash('error', i18n.t('flash.ai.analysisError'))
      }
    }

    return response.redirect(`/boats/${boatId}`)
  }

  /**
   * Suggestions de maintenance d'un moteur — réplique le pattern
   * `boatSuggestions` scopé sur un moteur : rôle → quota plan → contexte (pièces,
   * tâches, catalogue d'opérations) → service → redirection vers la page
   * moteur (la prop différée `aiSuggestions` recharge l'analyse).
   */
  async engineSuggestions({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()
    const boatId = Number(params.boatId)
    const engineId = Number(params.engineId)

    // Rôle avant plan, même ordre que `boatSuggestions` (#1195).
    await bouncer.with(BoatPolicy).authorize('view')

    await this.organizationService.loadForUser(user)
    this.quotaService.assertCanUseAI(user.organization)

    try {
      const boat = await this.boatService.getForUserOrFail(user, boatId)
      await bouncer.with(BoatPolicy).authorize('view', boat)

      const engine = boat.engines.find((e) => e.id === engineId)
      if (!engine) throw new BoatEquipmentNotFoundError()

      const locale = toAppLocale(i18n.locale)
      const input = await this.suggestionContextService.buildEngineInput(boat, engine, locale)

      const refresh = await this.aiAnalysisService.refreshEngineSuggestions(
        user.id,
        boat.id,
        engine.id,
        user.organization,
        input,
        locale
      )
      this.#flashRefresh({ session, i18n }, refresh)
    } catch (error) {
      if (error instanceof BoatNotFoundError) {
        // no flash — boat not found is handled silently
      } else if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
      } else if (error instanceof QuotaExceededError) {
        session.flash('error', i18n.t(quotaFlashKey(error)))
      } else if (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE) {
        throw error
      } else if (error instanceof AiProviderTimeoutError) {
        session.flash('error', i18n.t('flash.ai.timeout'))
      } else {
        session.flash('error', i18n.t('flash.ai.analysisError'))
      }
    }

    return response.redirect(`/boats/${boatId}/engines/${engineId}`)
  }

  /**
   * Diagnostic de panne moteur assisté par IA (#516) — réplique le pattern
   * `boatSuggestions` : rôle → quota plan → contexte moteur + checklists → service →
   * flash + redirection Inertia (la page checklist recharge l'analyse).
   */
  async engineDiagnosis({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const user = auth.getUserOrFail()

    // Rôle avant plan, même ordre que `boatSuggestions` (#1195).
    await bouncer.with(MaintenancePolicy).authorize('view')

    await this.organizationService.loadForUser(user)
    this.quotaService.assertCanUseAI(user.organization)

    const payload = await request.validateUsing(engineDiagnosisValidator)

    try {
      const boat = await this.boatService.getForUserOrFail(user, Number(params.boatId))
      await bouncer.with(MaintenancePolicy).authorize('view', boat)

      const engine = await this.diagnosticService.getEligibleEngineOrFail(
        user,
        boat,
        Number(params.engineId)
      )
      const context = await this.diagnosticService.getDiagnosisContext(engine)

      await this.aiAnalysisService.generateEngineDiagnosis(
        user.id,
        boat.id,
        engine.id,
        user.organization,
        {
          ...context,
          mode: payload.mode,
          userText: (payload.mode === 'symptoms' ? payload.symptoms : payload.notes) ?? '',
        },
        toAppLocale(i18n.locale),
        user.organization.aiSystemPrompt,
        user.organization.aiModelOverride
      )
    } catch (error) {
      if (error instanceof BoatNotFoundError) {
        // no flash — boat not found is handled silently
      } else if (error instanceof BoatEquipmentNotFoundError) {
        session.flash('error', i18n.t('flash.engine.notFound'))
      } else if (error instanceof EngineNotDiagnosticEligibleError) {
        session.flash('error', i18n.t('flash.diagnostic.notEligible'))
      } else if (error instanceof QuotaExceededError) {
        session.flash('error', i18n.t(quotaFlashKey(error)))
      } else if (error instanceof AiInvalidResponseError) {
        session.flash('error', i18n.t('flash.ai.diagnosisInvalidResponse'))
      } else if (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE) {
        throw error
      } else if (error instanceof AiProviderTimeoutError) {
        session.flash('error', i18n.t('flash.ai.timeout'))
      } else {
        session.flash('error', i18n.t('flash.ai.analysisError'))
      }
    }

    return response.redirect().back()
  }

  /** Message d'un refresh bateau ou moteur : réutilisé, vide, ou rien à dire. */
  #flashRefresh(ctx: Pick<HttpContext, 'session' | 'i18n'>, refresh: AiSuggestionsRefresh) {
    if (refresh.reusedFrom) {
      this.#flashReused(ctx, refresh.reusedFrom, refresh.suggestions.length === 0)
    } else if (refresh.suggestions.length === 0) {
      ctx.session.flash('info', ctx.i18n.t('flash.ai.nothingToReport'))
    }
  }

  /** « Rien n'a changé depuis l'analyse du … » (#1346) : aucun appel au modèle. */
  #flashReused(
    { session, i18n }: Pick<HttpContext, 'session' | 'i18n'>,
    reusedFrom: string,
    empty = false
  ) {
    const key = empty ? 'flash.ai.unchangedNothingToReport' : 'flash.ai.unchanged'
    session.flash('info', i18n.t(key, { date: formatDateLong(reusedFrom, i18n.locale) }))
  }
}
