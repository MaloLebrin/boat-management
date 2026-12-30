import AiAnalysis from '#models/ai_analysis'
import AiGateway from '#services/ai/ai_gateway'
import {
  buildBoatUserMessage,
  buildFleetUserMessage,
  buildSuggestionsCorrectiveMessage,
  buildSystemPrompt,
  parseSuggestionsResponse,
} from '#ai/prompts/suggestions_prompt'
import { buildEngineSuggestionsUserMessage } from '#ai/prompts/engine_suggestions_prompt'
import { computeContextHash } from '#utils/context_hash'
import {
  buildEngineDiagnosisSystemPrompt,
  buildEngineDiagnosisUserMessage,
  parseEngineDiagnosisResponse,
} from '#ai/prompts/engine_diagnosis_prompt'
import { AiInvalidResponseError } from '#exceptions/ai_errors'
import type Organization from '#models/organization'
import { AI_SUGGESTIONS_TEMPERATURE } from '#shared/constants/ai'
import type {
  AiGatewaySession,
  AiModelMessage,
  AiSuggestion,
  AiSuggestionLocale,
  BoatSuggestionsInput,
  EngineDiagnosisInput,
  EngineDiagnosisPanelData,
  EngineDiagnosisResult,
  EngineSuggestionsInput,
  FleetAnalysisInput,
} from '#shared/types/ai'
import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import { isEngineFamily } from '#shared/types/engine_catalog'

/**
 * Date du jour donnée au modèle (#1345). Lue ici, au moment de l'appel, et
 * passée aux prompt builders : elle n'entre pas dans l'input, donc pas dans
 * son `contextHash`.
 */
function todayIsoDate(): string {
  return DateTime.now().toISODate()!
}

@inject()
export default class AiAnalysisService {
  constructor(private aiGateway: AiGateway) {}

  /**
   * Get the latest fleet analysis for a user, in the locale they are browsing in.
   *
   * Le filtre par locale (#460) évite de ressortir une analyse française dans
   * une UI anglaise : les suggestions sont du texte libre généré par le modèle,
   * donc intraduisibles après coup. Sans analyse dans la locale courante le
   * panneau affiche son état vide et propose de relancer la génération.
   */
  async getLatestFleetAnalysis(
    userId: number,
    orgId: number,
    locale: AiSuggestionLocale
  ): Promise<AiAnalysis | null> {
    return AiAnalysis.query()
      .where('userId', userId)
      .where('organizationId', orgId)
      .where('kind', 'fleet_analysis')
      .where('locale', locale)
      .whereNull('boatId')
      .orderBy('createdAt', 'desc')
      .first()
  }

  /**
   * Get the latest boat suggestions for a user and boat, in the locale they are
   * browsing in (cf. `getLatestFleetAnalysis`).
   *
   * Les lignes `userId NULL` sont générées par le job planifié : elles
   * appartiennent à l'organisation et sont visibles de tous ses membres.
   */
  async getLatestBoatSuggestions(
    userId: number,
    boatId: number,
    orgId: number,
    locale: AiSuggestionLocale
  ): Promise<AiAnalysis | null> {
    return AiAnalysis.query()
      .where((query) => query.where('userId', userId).orWhereNull('userId'))
      .where('organizationId', orgId)
      .where('kind', 'boat_suggestions')
      .where('boatId', boatId)
      .where('locale', locale)
      .orderBy('createdAt', 'desc')
      .first()
  }

  /**
   * Dernières suggestions d'un moteur (`kind: 'engine_suggestions'`), lignes
   * planifiées (`userId NULL`) comprises — cf. `getLatestBoatSuggestions`.
   */
  async getLatestEngineSuggestions(
    userId: number,
    engineId: number,
    orgId: number,
    locale: AiSuggestionLocale
  ): Promise<AiAnalysis | null> {
    return AiAnalysis.query()
      .where((query) => query.where('userId', userId).orWhereNull('userId'))
      .where('organizationId', orgId)
      .where('kind', 'engine_suggestions')
      .where('boatEngineId', engineId)
      .where('locale', locale)
      .orderBy('createdAt', 'desc')
      .first()
  }

  /**
   * Dernière analyse d'un scope (bateau ou moteur) tous utilisateurs
   * confondus — utilisée par le job planifié pour la cadence et la
   * comparaison de `contextHash` : un refresh manuel récent compte autant
   * qu'une génération planifiée.
   */
  async getLatestForScope(
    kind: 'boat_suggestions' | 'engine_suggestions',
    orgId: number,
    scope: { boatId?: number; engineId?: number },
    locale: AiSuggestionLocale
  ): Promise<AiAnalysis | null> {
    const query = AiAnalysis.query()
      .where('organizationId', orgId)
      .where('kind', kind)
      .where('locale', locale)
      .orderBy('createdAt', 'desc')
    if (scope.boatId !== undefined) query.where('boatId', scope.boatId)
    if (scope.engineId !== undefined) query.where('boatEngineId', scope.engineId)
    return query.first()
  }

  async generateFleetAnalysis(
    userId: number,
    org: Organization,
    input: FleetAnalysisInput,
    locale: AiSuggestionLocale,
    orgSystemPrompt?: string | null,
    orgModelOverride?: string | null
  ): Promise<AiSuggestion[]> {
    const userMessage = buildFleetUserMessage(input, locale, todayIsoDate())
    const systemPrompt = buildSystemPrompt(locale)
    const systemContent = orgSystemPrompt ? `${orgSystemPrompt}\n\n${systemPrompt}` : systemPrompt

    const suggestions = await this.aiGateway.session(org, 'fleet_analysis', (session) =>
      this.#exchangeSuggestions(
        session,
        [
          { role: 'system', content: systemContent },
          { role: 'user', content: userMessage },
        ],
        locale,
        orgModelOverride
      )
    )

    await AiAnalysis.create({
      userId,
      organizationId: org.id,
      boatId: null,
      kind: 'fleet_analysis',
      locale,
      responseText: JSON.stringify(suggestions),
      createdAt: DateTime.now(),
    })

    return suggestions
  }

  /**
   * Appel du modèle pour une liste de suggestions (#1344) : température
   * basse, sortie JSON, et UNE relance corrective quand la réponse est
   * inexploitable. Les deux appels partagent une session — une seule
   * réservation de quota, tokens des deux émargés même si la relance échoue.
   *
   * Lève `AiInvalidResponseError` si la relance ne donne rien non plus :
   * l'appelant n'enregistre alors aucune analyse.
   *
   * Une liste vide **déclarée** (`{"suggestions":[]}`, #1345) n'est pas une
   * sortie inexploitable : elle est rendue telle quelle, sans relance, et
   * l'appelant l'enregistre — le scope n'a rien à signaler.
   */
  async #exchangeSuggestions(
    session: AiGatewaySession,
    messages: AiModelMessage[],
    locale: AiSuggestionLocale,
    model?: string | null
  ): Promise<AiSuggestion[]> {
    const options = { model, temperature: AI_SUGGESTIONS_TEMPERATURE, jsonOutput: true }

    const first = await session.chat(messages, options)
    try {
      return await parseSuggestionsResponse(first.content)
    } catch (error) {
      if (!(error instanceof AiInvalidResponseError)) throw error
    }

    // Une réponse vide ne se rejoue pas dans le fil (message assistant
    // vide refusé par les fournisseurs) : la relance repart du prompt seul.
    const retryMessages: AiModelMessage[] = first.content.trim()
      ? [
          ...messages,
          { role: 'assistant', content: first.content },
          { role: 'user', content: buildSuggestionsCorrectiveMessage(locale) },
        ]
      : messages
    const retry = await session.chat(retryMessages, options)
    return parseSuggestionsResponse(retry.content)
  }

  /**
   * `userId: null` = génération planifiée (job quotidien) : la ligne
   * appartient à l'organisation. Le `contextHash` stocké permet au job de
   * sauter la régénération quand le contexte n'a pas changé.
   *
   * @returns les suggestions enregistrées — liste vide quand le modèle n'a
   * rien à signaler (#1345), la ligne est alors enregistrée quand même.
   */
  async generateBoatSuggestions(
    userId: number | null,
    boatId: number,
    org: Organization,
    input: BoatSuggestionsInput,
    locale: AiSuggestionLocale,
    orgSystemPrompt?: string | null,
    orgModelOverride?: string | null
  ): Promise<AiSuggestion[]> {
    const userMessage = buildBoatUserMessage(input, locale, todayIsoDate())
    const systemPrompt = buildSystemPrompt(locale)
    const systemContent = orgSystemPrompt ? `${orgSystemPrompt}\n\n${systemPrompt}` : systemPrompt

    const suggestions = await this.aiGateway.session(org, 'boat_suggestions', (session) =>
      this.#exchangeSuggestions(
        session,
        [
          { role: 'system', content: systemContent },
          { role: 'user', content: userMessage },
        ],
        locale,
        orgModelOverride
      )
    )

    await AiAnalysis.create({
      userId,
      organizationId: org.id,
      boatId,
      kind: 'boat_suggestions',
      locale,
      responseText: JSON.stringify(suggestions),
      contextHash: computeContextHash(input),
      createdAt: DateTime.now(),
    })

    return suggestions
  }

  /**
   * Suggestions de maintenance d'un moteur — même cycle que
   * `generateBoatSuggestions` (passerelle IA → parse → persistance), scopé `boatEngineId` avec `kind: 'engine_suggestions'`.
   */
  async generateEngineSuggestions(
    userId: number | null,
    boatId: number,
    engineId: number,
    org: Organization,
    input: EngineSuggestionsInput,
    locale: AiSuggestionLocale,
    orgSystemPrompt?: string | null,
    orgModelOverride?: string | null
  ): Promise<AiSuggestion[]> {
    const userMessage = buildEngineSuggestionsUserMessage(input, locale, todayIsoDate())
    const systemPrompt = buildSystemPrompt(locale)
    const systemContent = orgSystemPrompt ? `${orgSystemPrompt}\n\n${systemPrompt}` : systemPrompt

    const suggestions = await this.aiGateway.session(org, 'engine_suggestions', (session) =>
      this.#exchangeSuggestions(
        session,
        [
          { role: 'system', content: systemContent },
          { role: 'user', content: userMessage },
        ],
        locale,
        orgModelOverride
      )
    )

    await AiAnalysis.create({
      userId,
      organizationId: org.id,
      boatId,
      boatEngineId: engineId,
      kind: 'engine_suggestions',
      locale,
      responseText: JSON.stringify(suggestions),
      contextHash: computeContextHash(input),
      createdAt: DateTime.now(),
    })

    return suggestions
  }

  /**
   * Dernier diagnostic moteur (#516) prêt pour le panneau de la page
   * checklist : résultat structuré + horodatage, ou `null` sans analyse dans
   * la locale courante (cf. `getLatestFleetAnalysis` pour le filtre locale).
   * Une ligne au JSON illisible est ignorée plutôt que de casser la page.
   */
  async getLatestEngineDiagnosis(
    userId: number,
    engineId: number,
    orgId: number,
    locale: AiSuggestionLocale
  ): Promise<EngineDiagnosisPanelData | null> {
    const analysis = await AiAnalysis.query()
      .where('userId', userId)
      .where('organizationId', orgId)
      .where('kind', 'engine_diagnosis')
      .where('boatEngineId', engineId)
      .where('locale', locale)
      .orderBy('createdAt', 'desc')
      .first()
    if (!analysis) return null

    try {
      return {
        result: JSON.parse(analysis.responseText) as EngineDiagnosisResult,
        createdAt: analysis.createdAt.toISO()!,
      }
    } catch {
      return null
    }
  }

  /**
   * Diagnostic de panne moteur (#516). Contrairement aux suggestions, une
   * réponse Mistral invalide lève `AiInvalidResponseError` (propagée au
   * contrôleur) et rien n'est persisté.
   */
  async generateEngineDiagnosis(
    userId: number,
    boatId: number,
    engineId: number,
    org: Organization,
    input: EngineDiagnosisInput,
    locale: AiSuggestionLocale,
    orgSystemPrompt?: string | null,
    orgModelOverride?: string | null
  ): Promise<EngineDiagnosisResult> {
    // La famille du moteur cadre le prompt et restreint les fiches
    // recommandables (#576) : un diesel ne doit pas être diagnostiqué en 2T.
    const family = isEngineFamily(input.engine.family) ? input.engine.family : null

    const userMessage = buildEngineDiagnosisUserMessage(input, locale)
    const systemPrompt = buildEngineDiagnosisSystemPrompt(locale, family)
    const systemContent = orgSystemPrompt ? `${orgSystemPrompt}\n\n${systemPrompt}` : systemPrompt

    const { content: rawResponse } = await this.aiGateway.run(
      org,
      'engine_diagnosis',
      [
        { role: 'system', content: systemContent },
        { role: 'user', content: userMessage },
      ],
      { model: orgModelOverride }
    )

    const result = await parseEngineDiagnosisResponse(rawResponse, family)

    await AiAnalysis.create({
      userId,
      organizationId: org.id,
      boatId,
      boatEngineId: engineId,
      kind: 'engine_diagnosis',
      locale,
      responseText: JSON.stringify(result),
      createdAt: DateTime.now(),
    })

    return result
  }
}
