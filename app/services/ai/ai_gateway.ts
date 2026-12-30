import { AiPayerNotAllowedError, AiSessionClosedError } from '#exceptions/ai_errors'
import Organization from '#models/organization'
import AiProviderRegistry from '#services/ai/ai_provider_registry'
import { runWithTimeout } from '#services/ai/provider_support'
import AiTokenQuotaService from '#services/ai_token_quota_service'
import OrganizationAiKeyService from '#services/organization_ai_key_service'
import PublicAiBudgetService from '#services/public_ai_budget_service'
import {
  AI_FEATURE_PAYERS,
  AI_FEATURE_TIMEOUT_MS,
  AI_FEATURES_WITH_BYOK,
} from '#shared/constants/ai'
import {
  DEFAULT_AI_MODEL_BY_PROVIDER,
  modelBelongsToProvider,
  type AiFeature,
  type AiGatewayCallOptions,
  type AiGatewaySession,
  type AiModelMessage,
  type AiModelReply,
  type AiPayer,
  type AiProvider,
} from '#shared/types/ai'
import env from '#start/env'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'

/** Ce qu'il faut pour appeler un fournisseur, et pour rendre ce qu'on a pris. */
interface AiFunding {
  provider: AiProvider
  /** `null` = clé de l'app (Mistral). */
  apiKey: string | null
  byok: boolean
  release(): Promise<void>
}

const NOTHING_TO_RELEASE = async () => {}

/**
 * Passerelle unique vers les modèles de langage (#1064, audit A-07).
 *
 * Avant elle, chaque feature recopiait « contrôle de quota → `chat` →
 * `recordUsage` », et le BYOK était câblé à la main dans le seul assistant.
 * Ici, un appel IA passe toujours par les mêmes étapes, dans le même ordre :
 *
 * 1. **qui paie** — clé BYOK de l'organisation si elle en a une active
 *    (`OrganizationAiKeyService`) et que la feature y est ouverte
 *    (`AI_FEATURES_WITH_BYOK`), sinon clé Mistral de l'app ;
 * 2. **contrôle avant l'appel** — réservation sur le quota mensuel de tokens
 *    (clé de l'app), budget quotidien global (visiteur anonyme), rien en BYOK
 *    (l'org consomme sur son compte) ;
 * 3. **appel borné dans le temps** — délai de la feature
 *    (`AI_FEATURE_TIMEOUT_MS`), modèle résolu pour le fournisseur ;
 * 4. **émargement** — tokens enregistrés sur l'org ou sur le budget public,
 *    y compris quand le tour échoue après avoir consommé ; en BYOK, dans un
 *    compteur à part, hors quota (#1132) ;
 * 5. **libération** de la réservation, quoi qu'il arrive.
 *
 * Aucun autre fichier n'appelle un adaptateur de fournisseur ni n'émarge au
 * quota de tokens : `tests/unit/hygiene/ai_gateway_only.spec.ts` le garantit.
 */
@inject()
export default class AiGateway {
  constructor(
    private providers: AiProviderRegistry,
    private aiTokenQuotaService: AiTokenQuotaService,
    private organizationAiKeyService: OrganizationAiKeyService,
    private publicAiBudgetService: PublicAiBudgetService
  ) {}

  /**
   * Un appel, émargé dès la réponse du modèle. C'est la forme des analyses :
   * le parse et la persistance qui suivent ne remettent pas en cause les
   * tokens consommés.
   *
   * Lève `QuotaExceededError('ai_tokens')` (quota de l'org),
   * `PublicAiDailyBudgetExhaustedError` (budget public) ou
   * `AiProviderTimeoutError` (délai de la feature dépassé).
   */
  async run(
    payer: Organization | AiPayer<Organization>,
    feature: AiFeature,
    messages: AiModelMessage[],
    options: AiGatewayCallOptions = {}
  ): Promise<AiModelReply> {
    return this.session(payer, feature, (session) => session.chat(messages, options))
  }

  /**
   * Plusieurs appels sous un seul contrôle de quota — un tour de chat avec sa
   * boucle d'outils, ou un appel suivi d'une validation qui doit réussir
   * avant tout émargement.
   *
   * L'usage cumulé est émargé à la fin de la session, **que `fn` aboutisse
   * ou lève** : une réponse invalide a consommé des tokens chez le
   * fournisseur, ils sont dus. Ne pas les compter laissait un tour en échec
   * gratuit — et, côté public, hors du budget quotidien censé le borner.
   *
   * La session est close à la sortie : un `session.chat` conservé et rappelé
   * après coup lève `AiSessionClosedError` au lieu de partir sans réservation.
   */
  async session<T>(
    payer: Organization | AiPayer<Organization>,
    feature: AiFeature,
    fn: (session: AiGatewaySession) => Promise<T>
  ): Promise<T> {
    const resolvedPayer = this.#toPayer(payer)
    if (!AI_FEATURE_PAYERS[feature].includes(resolvedPayer.kind)) {
      throw new AiPayerNotAllowedError(feature, resolvedPayer.kind)
    }
    const funding = await this.#fund(resolvedPayer, feature)
    const adapter = this.providers.get(funding.provider)
    const timeoutMs = AI_FEATURE_TIMEOUT_MS[feature]
    let tokensUsed = 0
    let closed = false

    const session: AiGatewaySession = {
      byok: funding.byok,
      provider: funding.provider,
      get tokensUsed() {
        return tokensUsed
      },
      chat: async (messages, options = {}) => {
        if (closed) throw new AiSessionClosedError(feature)
        const reply = await runWithTimeout(timeoutMs, (signal) =>
          adapter.chat({
            messages,
            model: this.#resolveModel(funding.provider, options.model ?? null),
            apiKey: funding.apiKey,
            tools: options.tools ?? [],
            timeoutMs,
            signal,
            temperature: options.temperature,
            jsonOutput: options.jsonOutput,
          })
        )
        tokensUsed += reply.tokensUsed
        return reply
      },
    }

    let result: T
    try {
      result = await fn(session)
    } catch (error) {
      closed = true
      // L'erreur qui compte est celle du tour : un échec d'émargement est
      // journalisé, il ne la masque pas.
      await this.#recordUsage(resolvedPayer, feature, funding, tokensUsed).catch(
        (recordError: unknown) => {
          logger.error(
            { err: recordError, feature, tokensUsed },
            'AiGateway: usage non émargé après un tour en échec'
          )
        }
      )
      await funding.release()
      throw error
    }

    closed = true
    try {
      await this.#recordUsage(resolvedPayer, feature, funding, tokensUsed)
    } finally {
      await funding.release()
    }
    return result
  }

  /**
   * L'organisation peut-elle encore lancer un appel ? Lecture seule, sans
   * réservation : sert aux traitements par lots (suggestions proactives) à
   * écarter une org avant de construire son contexte. Le contrôle opposable
   * reste celui de `run` / `session`.
   */
  async hasCapacity(organization: Organization, feature: AiFeature): Promise<boolean> {
    if ((await this.#resolveByokKey(organization, feature)) !== null) return true
    return this.aiTokenQuotaService.hasRemainingTokens(organization)
  }

  /** Clé de l'org pour cette feature, ou `null` : clé de l'app et quota. */
  async #resolveByokKey(organization: Organization, feature: AiFeature) {
    if (!AI_FEATURES_WITH_BYOK.includes(feature)) return null
    return this.organizationAiKeyService.resolveActiveKey(organization)
  }

  #toPayer(payer: Organization | AiPayer<Organization>): AiPayer<Organization> {
    return payer instanceof Organization ? { kind: 'organization', organization: payer } : payer
  }

  /** Étapes 1 et 2 : qui paie, et le contrôle qui en découle. */
  async #fund(payer: AiPayer<Organization>, feature: AiFeature): Promise<AiFunding> {
    if (payer.kind === 'organization') {
      const active = await this.#resolveByokKey(payer.organization, feature)
      // BYOK : l'organisation paie sa propre clé, donc pas de réservation
      // sur le quota de l'app (#776 conserve cette exception).
      if (active !== null) {
        return {
          provider: active.provider,
          apiKey: active.apiKey,
          byok: true,
          release: NOTHING_TO_RELEASE,
        }
      }
      const reservation = await this.aiTokenQuotaService.reserveTokens(payer.organization)
      return {
        provider: 'mistral',
        apiKey: null,
        byok: false,
        release: () => reservation.release(),
      }
    }

    if (payer.kind === 'public') {
      await this.publicAiBudgetService.assertDailyBudgetAvailable()
    }
    return { provider: 'mistral', apiKey: null, byok: false, release: NOTHING_TO_RELEASE }
  }

  /**
   * Étape 4. En BYOK l'usage reste mesuré, mais à part (#1132) : payé par la
   * clé de l'org, il ne doit ni entamer le quota de l'app ni déclencher la
   * notification de seuil. L'usage d'une organisation est ventilé par feature
   * (#1346) ; celui des visiteurs l'est déjà par surface publique.
   */
  async #recordUsage(
    payer: AiPayer<Organization>,
    feature: AiFeature,
    funding: AiFunding,
    tokensUsed: number
  ): Promise<void> {
    if (payer.kind === 'organization') {
      await (funding.byok
        ? this.aiTokenQuotaService.recordByokUsage(payer.organization, tokensUsed, feature)
        : this.aiTokenQuotaService.recordUsage(payer.organization, tokensUsed, feature))
    } else if (payer.kind === 'public') {
      await this.publicAiBudgetService.recordTokens(payer.surface, payer.ip, tokensUsed)
    }
  }

  /**
   * Un `aiModelOverride` étranger au fournisseur de l'appel est ignoré
   * (défaut du fournisseur) : le réglage de l'org peut désigner un modèle
   * Claude pour son copilote alors qu'une analyse part chez Mistral.
   */
  #resolveModel(provider: AiProvider, model: string | null): string {
    if (model && modelBelongsToProvider(model, provider)) return model
    return provider === 'mistral'
      ? env.get('AI_MODEL', DEFAULT_AI_MODEL_BY_PROVIDER.mistral)
      : DEFAULT_AI_MODEL_BY_PROVIDER[provider]
  }
}
