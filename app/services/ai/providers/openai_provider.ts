import { AiProviderKeyMissingError } from '#exceptions/ai_errors'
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
import { inject } from '@adonisjs/core'
import OpenAI from 'openai'

type OpenAiWireMessage =
  | { role: 'system' | 'user'; content: string }
  | {
      role: 'assistant'
      content: string
      tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
    }
  | { role: 'tool'; content: string; tool_call_id: string }

/** Fil neutre → messages OpenAI (snake_case `tool_calls` / `tool_call_id`). */
export function toOpenAiMessages(messages: AiModelMessage[]): OpenAiWireMessage[] {
  return messages.map((m) => {
    if (m.role === 'tool') {
      return { role: 'tool', content: m.content, tool_call_id: m.toolCallId ?? '' }
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content,
        tool_calls: m.toolCalls.map((call) => ({
          id: call.id,
          type: 'function' as const,
          function: { name: call.name, arguments: JSON.stringify(call.arguments) },
        })),
      }
    }
    return { role: m.role, content: m.content }
  })
}

/** Adaptateur OpenAI (ChatGPT) — BYOK uniquement, il n'y a pas de clé d'app. */
@inject()
export default class OpenAiProvider implements AiProviderAdapter {
  readonly name = 'openai' as const

  async chat(request: AiProviderRequest): Promise<AiModelReply> {
    if (!request.apiKey) throw new AiProviderKeyMissingError(this.name)
    const client = new OpenAI(sdkClientOptions(request.apiKey, request.timeoutMs).openai)

    // Le shape system/user/assistant passe tel quel en chat.completions.
    const response = await client.chat.completions.create(
      {
        model: request.model,
        messages: toOpenAiMessages(request.messages) as OpenAI.ChatCompletionMessageParam[],
        ...(request.tools.length
          ? { tools: toFunctionDialectTools(request.tools) as OpenAI.ChatCompletionTool[] }
          : {}),
      },
      { signal: request.signal }
    )

    const message = response.choices[0]?.message

    return {
      content: message?.content ?? '',
      toolCalls: parseFunctionDialectToolCalls(
        message?.tool_calls?.filter(
          (toolCall): toolCall is OpenAI.ChatCompletionMessageToolCall & { type: 'function' } =>
            toolCall.type === 'function'
        )
      ),
      tokensUsed: response.usage?.total_tokens ?? 0,
    }
  }
}
