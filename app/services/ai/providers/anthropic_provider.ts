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
import Anthropic from '@anthropic-ai/sdk'
import { inject } from '@adonisjs/core'

/**
 * L'API Anthropic exige `max_tokens` (pas de défaut SDK). 8192 laisse une
 * marge large aux réponses JSON de l'assistant sans autoriser des sorties
 * démesurées sur la clé de l'org.
 */
const ANTHROPIC_MAX_TOKENS = 8192

type AnthropicContentBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string }

interface AnthropicWireMessage {
  role: 'user' | 'assistant'
  content: string | AnthropicContentBlock[]
}

/**
 * Fil neutre → messages Anthropic. Le système est extrait à part (paramètre
 * top-level), les appels d'outils deviennent des blocs `tool_use` du message
 * assistant et les résultats repartent en blocs `tool_result` d'un message
 * `user` — les résultats consécutifs sont regroupés dans le même message,
 * comme l'API l'exige après un tour à plusieurs appels.
 */
export function toAnthropicPayload(messages: AiModelMessage[]): {
  system: string
  messages: AnthropicWireMessage[]
} {
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n')

  const thread: AnthropicWireMessage[] = []
  for (const message of messages) {
    if (message.role === 'system') continue

    if (message.role === 'tool') {
      const block: AnthropicContentBlock = {
        type: 'tool_result',
        tool_use_id: message.toolCallId ?? '',
        content: message.content,
      }
      const last = thread.at(-1)
      if (last && last.role === 'user' && Array.isArray(last.content)) {
        last.content.push(block)
      } else {
        thread.push({ role: 'user', content: [block] })
      }
      continue
    }

    if (message.role === 'assistant' && message.toolCalls?.length) {
      const blocks: AnthropicContentBlock[] = []
      if (message.content) blocks.push({ type: 'text', text: message.content })
      for (const call of message.toolCalls) {
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments })
      }
      thread.push({ role: 'assistant', content: blocks })
      continue
    }

    thread.push({ role: message.role, content: message.content })
  }

  return { system, messages: thread }
}

/** Définitions neutres → `tools` Anthropic (`input_schema`). */
export function toAnthropicTools(tools: AiToolDefinition[]) {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.parameters,
  }))
}

/** Adaptateur Anthropic (Claude) — BYOK uniquement, il n'y a pas de clé d'app. */
@inject()
export default class AnthropicProvider implements AiProviderAdapter {
  readonly name = 'anthropic' as const

  async chat(request: AiProviderRequest): Promise<AiModelReply> {
    if (!request.apiKey) throw new AiProviderKeyMissingError(this.name)
    const client = new Anthropic(sdkClientOptions(request.apiKey, request.timeoutMs).anthropic)

    // Anthropic : le prompt système est un paramètre top-level, pas un message.
    const { system, messages: thread } = toAnthropicPayload(request.messages)

    const response = await client.messages.create(
      {
        model: request.model,
        max_tokens: ANTHROPIC_MAX_TOKENS,
        system: system || undefined,
        messages: thread as Anthropic.MessageParam[],
        ...(request.tools.length
          ? { tools: toAnthropicTools(request.tools) as Anthropic.Tool[] }
          : {}),
      },
      { signal: request.signal }
    )

    const content = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('')

    const toolCalls: AiToolCall[] = response.content
      .filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use')
      .map((block) => ({
        id: block.id,
        name: block.name,
        arguments: parseToolArguments(block.input),
      }))

    return {
      content,
      toolCalls,
      tokensUsed: (response.usage?.input_tokens ?? 0) + (response.usage?.output_tokens ?? 0),
    }
  }
}
