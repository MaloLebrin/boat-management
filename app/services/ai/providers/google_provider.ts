import { AiProviderKeyMissingError } from '#exceptions/ai_errors'
import { parseToolArguments, sdkClientOptions } from '#services/ai/provider_support'
import type {
  AiModelMessage,
  AiModelReply,
  AiProviderAdapter,
  AiProviderRequest,
  AiToolCall,
  AiToolDefinition,
} from '#shared/types/ai'
import { GoogleGenAI } from '@google/genai'
import { inject } from '@adonisjs/core'

interface GooglePart {
  text?: string
  functionCall?: { id?: string; name: string; args: Record<string, unknown> }
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> }
}

interface GoogleContent {
  role: 'user' | 'model'
  parts: GooglePart[]
}

/**
 * Fil neutre → `contents` Gemini. Les rôles deviennent `user` | `model`, les
 * appels d'outils des parts `functionCall` et les résultats des parts
 * `functionResponse` (regroupées dans un même tour `user`). Gemini identifie
 * un résultat par le **nom** de la fonction : le nom est retrouvé depuis les
 * appels du message assistant précédent via le `toolCallId`.
 */
export function toGoogleContents(messages: AiModelMessage[]): {
  system: string
  contents: GoogleContent[]
} {
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n')

  const callNamesById = new Map<string, string>()
  for (const message of messages) {
    for (const call of message.toolCalls ?? []) callNamesById.set(call.id, call.name)
  }

  const contents: GoogleContent[] = []
  for (const message of messages) {
    if (message.role === 'system') continue

    if (message.role === 'tool') {
      const part: GooglePart = {
        functionResponse: {
          id: message.toolCallId,
          name: callNamesById.get(message.toolCallId ?? '') ?? 'unknown',
          response: { result: message.content },
        },
      }
      const last = contents.at(-1)
      if (last && last.role === 'user' && last.parts.every((p) => p.functionResponse)) {
        last.parts.push(part)
      } else {
        contents.push({ role: 'user', parts: [part] })
      }
      continue
    }

    if (message.role === 'assistant' && message.toolCalls?.length) {
      const parts: GooglePart[] = []
      if (message.content) parts.push({ text: message.content })
      for (const call of message.toolCalls) {
        parts.push({ functionCall: { id: call.id, name: call.name, args: call.arguments } })
      }
      contents.push({ role: 'model', parts })
      continue
    }

    contents.push({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    })
  }

  return { system, contents }
}

/** Définitions neutres → `functionDeclarations` Gemini. */
export function toGoogleTools(tools: AiToolDefinition[]) {
  return [
    {
      functionDeclarations: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      })),
    },
  ]
}

/**
 * `functionCalls` Gemini → appels neutres. Gemini omet souvent l'`id` : un
 * identifiant synthétique stable est posé pour que le résultat puisse être
 * réapparié (le nom, lui, est retrouvé via `callNamesById`).
 */
export function parseGoogleToolCalls(
  rawCalls: { id?: string; name?: string; args?: Record<string, unknown> }[] | undefined
): AiToolCall[] {
  if (!rawCalls) return []
  return rawCalls
    .filter((call) => Boolean(call.name))
    .map((call, index) => ({
      id: call.id || `google_call_${index}`,
      name: call.name as string,
      arguments: parseToolArguments(call.args),
    }))
}

/** Adaptateur Google (Gemini) — BYOK uniquement, il n'y a pas de clé d'app. */
@inject()
export default class GoogleProvider implements AiProviderAdapter {
  readonly name = 'google' as const

  async chat(request: AiProviderRequest): Promise<AiModelReply> {
    if (!request.apiKey) throw new AiProviderKeyMissingError(this.name)
    const client = new GoogleGenAI(sdkClientOptions(request.apiKey, request.timeoutMs).google)

    // Gemini : rôles `user` | `model`, prompt système via `systemInstruction`.
    const { system, contents } = toGoogleContents(request.messages)

    const config: Record<string, unknown> = { abortSignal: request.signal }
    if (system) config.systemInstruction = system
    if (request.tools.length) config.tools = toGoogleTools(request.tools)

    const response = await client.models.generateContent({
      model: request.model,
      contents: contents as Parameters<typeof client.models.generateContent>[0]['contents'],
      config,
    })

    return {
      content: response.text ?? '',
      toolCalls: parseGoogleToolCalls(
        response.functionCalls as Parameters<typeof parseGoogleToolCalls>[0]
      ),
      tokensUsed: response.usageMetadata?.totalTokenCount ?? 0,
    }
  }
}
