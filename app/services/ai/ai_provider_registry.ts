import AnthropicProvider from '#services/ai/providers/anthropic_provider'
import GoogleProvider from '#services/ai/providers/google_provider'
import MistralProvider from '#services/ai/providers/mistral_provider'
import OpenAiProvider from '#services/ai/providers/openai_provider'
import type { AiProvider, AiProviderAdapter } from '#shared/types/ai'
import { inject } from '@adonisjs/core'

/**
 * Annuaire des adaptateurs de fournisseurs (#1064). `AiGateway` est son seul
 * client ; les tests le remplacent par un faux adaptateur
 * (`swapFakeAiProvider`), ce qui exerce la vraie passerelle — résolution de
 * clé, quota, délai, émargement — sans appeler de fournisseur.
 */
@inject()
export default class AiProviderRegistry {
  readonly #adapters: Record<AiProvider, AiProviderAdapter>

  constructor(
    mistral: MistralProvider,
    anthropic: AnthropicProvider,
    openai: OpenAiProvider,
    google: GoogleProvider
  ) {
    this.#adapters = { mistral, anthropic, openai, google }
  }

  get(provider: AiProvider): AiProviderAdapter {
    return this.#adapters[provider]
  }
}
