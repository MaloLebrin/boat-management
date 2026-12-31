import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import i18nManager from '@adonisjs/i18n/services/main'
import { DateTime } from 'luxon'
import { QuotaExceededError } from '#exceptions/quota_errors'
import AiAnalysis from '#models/ai_analysis'
import Boat from '#models/boat'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import AiAnalysisService from '#services/ai_analysis_service'
import AiSuggestionContextService from '#services/ai_suggestion_context_service'
import AiGateway from '#services/ai/ai_gateway'
import NotificationService from '#services/notification_service'
import QuotaService from '#services/quota_service'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { AiSuggestion, AiSuggestionLocale } from '#shared/types/ai'

/** Cadence : pas de régénération d'une analyse plus récente que N jours. */
const MIN_AGE_DAYS = 7
/** Anti-doublon : pas de re-notification d'un même bateau avant N jours. */
const NOTIF_DEDUPE_DAYS = 6
/**
 * Garde-fou : plafond d'appels Mistral **par jour** (Paris), toutes
 * organisations et tous scopes confondus. Depuis le fan-out (#1068), chaque
 * organisation a son job : le plafond se lit donc dans `ai_analyses` (lignes
 * proactives, `userId: null`, du jour), partagé par tous ces jobs. Ils passent
 * un par un (file `ai_batch`, concurrence 1) : pas de course sur ce compte.
 */
const MAX_GENERATIONS_PER_DAY = 200
const PROACTIVE_KINDS = ['boat_suggestions', 'engine_suggestions'] as const

export interface ProactiveRunResult {
  /** Analyses enregistrées, listes vides comprises. */
  generated: number
  /** Dont celles où le modèle n'a rien eu à signaler (#1345) : aucune notification. */
  generatedEmpty: number
  skippedRecent: number
  skippedUnchanged: number
  notified: number
}

/** Bateau dont au moins une analyse (bateau ou moteur) a été régénérée. */
interface RegeneratedBoat {
  organizationId: number
  boatId: number
  boatName: string
  /** Langue des analyses générées : seuls les admins qui la lisent sont prévenus (#1350). */
  locale: AiSuggestionLocale
  count: number
}

/**
 * Génération planifiée des suggestions IA (bateaux + moteurs).
 *
 * Parcourt les organisations éligibles (`canUseAI`, quota de tokens non
 * épuisé, hors démo) et régénère les analyses dont le contexte a changé —
 * comparaison de `contextHash` avec la dernière analyse du scope (une échéance
 * qui change de palier compte comme un changement, #1346), cadence
 * minimale de {@link MIN_AGE_DAYS} jours. Les lignes créées portent
 * `userId: null` : elles appartiennent à l'organisation. Une seule langue par
 * organisation (#1350, cf. `organizationLocale`) : les autres s'obtiennent par
 * le refresh manuel. Chaque bateau régénéré **avec au moins une suggestion**
 * vaut une notification `ai.suggestions_ready` aux admins de l'org qui lisent
 * cette langue (anti-spam `createIfNotRecent`, cf. `NotificationScanService`).
 * Une analyse vide (#1345) est enregistrée — le scope est traité, son empreinte
 * posée — sans prévenir personne.
 *
 * Orgs et analyses sont traitées séquentiellement : le verrou d'org du quota
 * est mono-processus et Mistral limite le débit — paralléliser n'apporterait
 * rien de sûr.
 */
@inject()
export default class AiProactiveSuggestionService {
  constructor(
    private aiAnalysisService: AiAnalysisService,
    private contextService: AiSuggestionContextService,
    private aiGateway: AiGateway,
    private quotaService: QuotaService,
    private notificationService: NotificationService
  ) {}

  /**
   * Organisations à distribuer, une par job unitaire (#1068) : hors démo, et
   * seulement celles qui ont droit à l'IA avec du quota — inutile de mettre en
   * file un job qui ne ferait rien. Le job unitaire revérifie : le quota a pu
   * bouger entre-temps.
   */
  async organizationIds(): Promise<number[]> {
    const organizations = await Organization.query().whereNot('slug', DEMO_ORG_SLUG).orderBy('id')
    const eligible: number[] = []
    for (const org of organizations) {
      if (await this.isOrgEligible(org)) eligible.push(org.id)
    }
    return eligible
  }

  /**
   * @param organizationId limite le run à une organisation (job unitaire du
   * fan-out, #1068). Le plafond {@link MAX_GENERATIONS_PER_DAY} reste global :
   * ce qui a déjà été généré aujourd'hui, pour n'importe quelle organisation,
   * en est déduit.
   */
  async run(organizationId?: number): Promise<ProactiveRunResult> {
    const result: ProactiveRunResult = {
      generated: 0,
      generatedEmpty: 0,
      skippedRecent: 0,
      skippedUnchanged: 0,
      notified: 0,
    }
    const regeneratedBoats = new Map<number, RegeneratedBoat>()
    const budget = MAX_GENERATIONS_PER_DAY - (await this.generatedToday())
    if (budget <= 0) {
      logger.warn('AiProactiveSuggestionService: daily generation cap reached, skipping run')
      return result
    }

    const organizations = await Organization.query()
      .whereNot('slug', DEMO_ORG_SLUG)
      .if(organizationId !== undefined, (query) => query.where('id', organizationId!))
      .orderBy('id')

    for (const org of organizations) {
      if (result.generated >= budget) break
      if (!(await this.isOrgEligible(org))) continue

      await this.runForOrg(org, result, regeneratedBoats, budget)
    }

    result.notified = await this.notifyAdmins(regeneratedBoats)
    return result
  }

  /** Générations proactives (`userId: null`) déjà faites aujourd'hui, jour de Paris. */
  private async generatedToday(): Promise<number> {
    const dayStart = DateTime.now().setZone('Europe/Paris').startOf('day')
    const row = await AiAnalysis.query()
      .whereNull('userId')
      .whereIn('kind', [...PROACTIVE_KINDS])
      .where('createdAt', '>=', dayStart.toUTC().toISO()!)
      .count('* as total')
      .first()
    return Number(row?.$extras.total ?? 0)
  }

  /** Plan `canUseAI` + quota mensuel de tokens non épuisé. */
  private async isOrgEligible(org: Organization): Promise<boolean> {
    try {
      this.quotaService.assertCanUseAI(org)
      // Simple filtre avant de construire le contexte : le contrôle opposable
      // (réservation) reste celui de la passerelle au moment de l'appel.
      return await this.aiGateway.hasCapacity(org, 'boat_suggestions')
    } catch (error) {
      if (error instanceof QuotaExceededError) return false
      throw error
    }
  }

  private async runForOrg(
    org: Organization,
    result: ProactiveRunResult,
    regeneratedBoats: Map<number, RegeneratedBoat>,
    budget: number
  ): Promise<void> {
    const locale = await this.organizationLocale(org.id)
    if (locale === null) return

    const boats = await Boat.query()
      .where('organizationId', org.id)
      .preload('engines', (query) => query.orderBy('id', 'asc'))
      .orderBy('id', 'asc')

    for (const boat of boats) {
      const scopes: Array<{ kind: 'boat_suggestions' | 'engine_suggestions'; engineId?: number }> =
        [
          { kind: 'boat_suggestions' },
          ...boat.engines.map((engine) => ({
            kind: 'engine_suggestions' as const,
            engineId: engine.id,
          })),
        ]

      for (const scope of scopes) {
        if (result.generated >= budget) return

        try {
          const suggestions = await this.generateScopeIfStale(org, boat, scope, locale, result)
          // « Rien à signaler » ne mérite pas une notification (#1345).
          if (suggestions !== null && suggestions > 0) {
            this.recordRegeneratedBoat(regeneratedBoats, boat, locale)
          }
        } catch (error) {
          if (error instanceof QuotaExceededError) {
            // Quota de tokens atteint en cours de route : on abandonne
            // l'organisation sans faire échouer le run (cf. RunAiChat).
            logger.warn(
              { organizationId: org.id },
              'AiProactiveSuggestionService: token quota reached, skipping organization'
            )
            return
          }
          // Un bateau en erreur ne doit pas couler le run entier.
          logger.error(
            { err: error, organizationId: org.id, boatId: boat.id, scope },
            'AiProactiveSuggestionService: generation failed'
          )
        }
      }
    }
  }

  /**
   * Régénère un scope (bateau ou moteur) dans une locale si sa dernière
   * analyse est assez ancienne ET que le contexte a changé. Une échéance
   * devenue proche ou dépassée change l'empreinte (#1346) : une analyse vide ne
   * la tait donc pas pour toujours.
   *
   * @returns le nombre de suggestions de l'analyse enregistrée (0 quand le
   * modèle n'a rien à signaler), ou `null` si le scope a été sauté
   */
  private async generateScopeIfStale(
    org: Organization,
    boat: Boat,
    scope: { kind: 'boat_suggestions' | 'engine_suggestions'; engineId?: number },
    locale: AiSuggestionLocale,
    result: ProactiveRunResult
  ): Promise<number | null> {
    const latest = await this.aiAnalysisService.getLatestForScope(
      scope.kind,
      org.id,
      scope.kind === 'boat_suggestions' ? { boatId: boat.id } : { engineId: scope.engineId },
      locale
    )

    if (latest && latest.createdAt > DateTime.now().minus({ days: MIN_AGE_DAYS })) {
      result.skippedRecent++
      return null
    }

    let suggestions: AiSuggestion[]
    if (scope.kind === 'boat_suggestions') {
      const input = await this.contextService.buildBoatInput(boat.id)
      if (latest?.contextHash === this.aiAnalysisService.boatContextHash(org, input, locale)) {
        result.skippedUnchanged++
        return null
      }
      suggestions = await this.aiAnalysisService.generateBoatSuggestions(
        null,
        boat.id,
        org,
        input,
        locale,
        org.aiSystemPrompt,
        org.aiModelOverride
      )
    } else {
      const engine = boat.engines.find((e) => e.id === scope.engineId)!
      const input = await this.contextService.buildEngineInput(boat, engine, locale)
      if (latest?.contextHash === this.aiAnalysisService.engineContextHash(org, input, locale)) {
        result.skippedUnchanged++
        return null
      }
      suggestions = await this.aiAnalysisService.generateEngineSuggestions(
        null,
        boat.id,
        engine.id,
        org,
        input,
        locale,
        org.aiSystemPrompt,
        org.aiModelOverride
      )
    }

    result.generated++
    if (suggestions.length === 0) result.generatedEmpty++
    return suggestions.length
  }

  private recordRegeneratedBoat(
    map: Map<number, RegeneratedBoat>,
    boat: Boat,
    locale: AiSuggestionLocale
  ): void {
    const existing = map.get(boat.id)
    if (existing) {
      existing.count++
      return
    }
    map.set(boat.id, {
      organizationId: boat.organizationId,
      boatId: boat.id,
      boatName: boat.name,
      locale,
      count: 1,
    })
  }

  /**
   * Langue unique des analyses planifiées (#1350) : celle de l'admin dont
   * l'adhésion est la plus ancienne, à défaut celle du membre le plus ancien.
   * Le modèle n'a pas de propriétaire d'organisation. L'`id` départage deux
   * adhésions de même date (backfill, import).
   *
   * @returns `null` pour une organisation sans membre : rien à générer
   */
  private async organizationLocale(organizationId: number): Promise<AiSuggestionLocale | null> {
    const memberships = await OrganizationMembership.query()
      .where('organizationId', organizationId)
      .orderBy('createdAt', 'asc')
      .orderBy('id', 'asc')
      .preload('user')
    const reference = memberships.find(({ role }) => role === 'admin') ?? memberships.at(0)
    return reference ? toAppLocale(reference.user.locale) : null
  }

  /**
   * Une notification `ai.suggestions_ready` par (bateau régénéré × admin de
   * l'org qui lit la langue générée), dédupliquée sur {@link NOTIF_DEDUPE_DAYS}
   * jours. Prévenir un admin d'une autre langue le mènerait à un panneau vide :
   * les lectures filtrent par locale (#1350).
   */
  private async notifyAdmins(regeneratedBoats: Map<number, RegeneratedBoat>): Promise<number> {
    if (regeneratedBoats.size === 0) return 0

    const groups = [...regeneratedBoats.values()]
    const orgIds = [...new Set(groups.map((group) => group.organizationId))]
    const adminsByOrg = new Map(
      await Promise.all(orgIds.map(async (orgId) => [orgId, await this.adminsFor(orgId)] as const))
    )

    const results = await Promise.all(
      groups.flatMap((group) => {
        const params = { boatName: group.boatName, count: String(group.count) }
        const locale = i18nManager.locale(group.locale)
        const readers = (adminsByOrg.get(group.organizationId) ?? []).filter(
          (admin) => toAppLocale(admin.user.locale) === group.locale
        )
        return readers.map((admin) => {
          return this.notificationService.createIfNotRecent(
            {
              userId: admin.user.id,
              organizationId: group.organizationId,
              type: 'ai.suggestions_ready',
              severity: 'info',
              title: locale.formatMessage(
                'notifications.messages.ai.suggestions_ready.title',
                params
              ),
              body: locale.formatMessage(
                'notifications.messages.ai.suggestions_ready.body',
                params
              ),
              actionUrl: `/boats/${group.boatId}`,
              metadata: { boatId: group.boatId, count: group.count },
            },
            { metadataKey: 'boatId', withinDays: NOTIF_DEDUPE_DAYS }
          )
        })
      })
    )

    return results.filter((notification) => notification !== null).length
  }

  /** Admins d'une organisation, relation `user` préchargée (cf. `NotificationScanService`). */
  private async adminsFor(organizationId: number): Promise<OrganizationMembership[]> {
    return OrganizationMembership.query()
      .where('organizationId', organizationId)
      .where('role', 'admin')
      .preload('user')
  }
}
