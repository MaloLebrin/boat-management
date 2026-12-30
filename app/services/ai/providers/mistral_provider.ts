import {
  parseFunctionDialectToolCalls,
  sdkClientOptions,
  toFunctionDialectTools,
} from '#services/ai/provider_support'
import type {
  AiModelMessage,
  AiModelReply,
  AiProviderAdapter,
  AiProviderRequest,
} from '#shared/types/ai'
import env from '#start/env'
import { inject } from '@adonisjs/core'
import { Mistral } from '@mistralai/mistralai'

interface FunctionDialectToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

type FunctionDialectMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: FunctionDialectToolCall[] }
  | { role: 'tool'; content: string; toolCallId: string }

/**
 * Fil neutre → messages Mistral (camelCase). Un message assistant porteur
 * d'appels garde ses `toolCalls`, un résultat d'outil devient un rôle `tool`
 * avec son `toolCallId`.
 */
export function toMistralMessages(messages: AiModelMessage[]): FunctionDialectMessage[] {
  return messages.map((m) => {
    if (m.role === 'tool') {
      return { role: 'tool', content: m.content, toolCallId: m.toolCallId ?? '' }
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content,
        toolCalls: m.toolCalls.map((call) => ({
          id: call.id,
          type: 'function' as const,
          function: { name: call.name, arguments: JSON.stringify(call.arguments) },
        })),
      }
    }
    return { role: m.role, content: m.content }
  })
}

/**
 * Adaptateur Mistral — le seul fournisseur qui a une clé d'app. Sans clé
 * dans la requête, l'appel part sur `MISTRAL_API_KEY` (client mis en cache) ;
 * avec une clé BYOK, un client dédié est construit pour l'appel et l'org
 * consomme sur son compte.
 *
 * Seul fichier du dépôt qui importe `@mistralai/mistralai`.
 */
/**
 * Options d'échantillonnage et de format (#1344), absentes quand l'appelant
 * ne les demande pas : le défaut de Mistral s'applique alors.
 */
export function mistralSamplingOptions(
  request: Pick<AiProviderRequest, 'temperature' | 'jsonOutput'>
): { temperature?: number; responseFormat?: { type: 'json_object' } } {
  return {
    ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
    ...(request.jsonOutput ? { responseFormat: { type: 'json_object' as const } } : {}),
  }
}

@inject()
export default class MistralProvider implements AiProviderAdapter {
  readonly name = 'mistral' as const
  #appClient: Mistral

  constructor() {
    // Le délai de la requête est passé à chaque appel (`timeoutMs` + signal) :
    // le client de l'app sert à la fois les tours de chat et les analyses.
    this.#appClient = new Mistral({ apiKey: env.get('MISTRAL_API_KEY').release() })
  }

  async chat(request: AiProviderRequest): Promise<AiModelReply> {
    const client = request.apiKey
      ? new Mistral(sdkClientOptions(request.apiKey, request.timeoutMs).mistral)
      : this.#appClient
    const response = await client.chat.complete(
      {
        model: request.model,
        messages: toMistralMessages(request.messages) as Parameters<
          typeof client.chat.complete
        >[0]['messages'],
        ...(request.tools.length ? { tools: toFunctionDialectTools(request.tools) } : {}),
        ...mistralSamplingOptions(request),
      },
      { timeoutMs: request.timeoutMs, signal: request.signal }
    )

    const tokensUsed = response.usage?.totalTokens ?? 0
    const message = response.choices?.[0]?.message
    const toolCalls = parseFunctionDialectToolCalls(
      message?.toolCalls as Parameters<typeof parseFunctionDialectToolCalls>[0]
    )

    const raw = message?.content
    if (!raw) return { content: '', toolCalls, tokensUsed }

    const content =
      typeof raw === 'string'
        ? raw
        : raw
            .filter((chunk) => chunk.type === 'text')
            .map((chunk) => chunk.text)
            .join('')

    return { content, toolCalls, tokensUsed }
  }
}
