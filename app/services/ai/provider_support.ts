import { AiProviderTimeoutError } from '#exceptions/ai_errors'
import { AI_SDK_MAX_RETRIES } from '#shared/constants/ai'
import type { AiToolCall, AiToolDefinition } from '#shared/types/ai'

/**
 * Outils communs aux adaptateurs de fournisseurs (#1064) : lecture des
 * arguments d'outil, dialecte « function calling » partagé par Mistral et
 * OpenAI, borne de durée des appels (#853).
 */

/**
 * Arguments d'un appel d'outil tels que rendus par un SDK : objet chez
 * Anthropic/Google, string JSON (parfois objet) chez Mistral/OpenAI. Un JSON
 * invalide dégrade en `{}` — l'exécuteur d'outil répondra par une erreur que
 * le modèle pourra corriger au tour suivant, plutôt qu'un crash du tour.
 */
export function parseToolArguments(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      // string non-JSON → arguments vides
    }
  }
  return {}
}

/** Définitions neutres → `tools` de type `function` (Mistral et OpenAI). */
export function toFunctionDialectTools(tools: AiToolDefinition[]) {
  return tools.map((tool) => ({
    type: 'function' as const,
    function: { name: tool.name, description: tool.description, parameters: tool.parameters },
  }))
}

/** `tool_calls` Mistral/OpenAI → appels neutres (arguments string ou objet). */
export function parseFunctionDialectToolCalls(
  rawCalls:
    | { id?: string | null; function: { name: string; arguments: unknown } }[]
    | null
    | undefined
): AiToolCall[] {
  if (!rawCalls) return []
  return rawCalls.map((call, index) => ({
    id: call.id ?? `call_${index}`,
    name: call.function.name,
    arguments: parseToolArguments(call.function.arguments),
  }))
}

/**
 * Exécute un appel fournisseur borné dans le temps (#853). `fn` reçoit un
 * signal qu'il transmet au SDK pour que la requête HTTP soit réellement
 * annulée. La course avec le minuteur borne aussi un SDK qui ignorerait le
 * signal. Tout échec après expiration du délai devient
 * `AiProviderTimeoutError`, quelle que soit la classe d'erreur propre au SDK.
 */
export async function runWithTimeout<T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController()
  let timer: NodeJS.Timeout | undefined
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new AiProviderTimeoutError(timeoutMs))
    }, timeoutMs)
  })

  try {
    return await Promise.race([fn(controller.signal), expired])
  } catch (error) {
    if (controller.signal.aborted) throw new AiProviderTimeoutError(timeoutMs)
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Options de construction des clients SDK (#853). Le délai du SDK doublonne
 * celui de `runWithTimeout`, qui reste la borne effective. Les relances
 * automatiques passent de 2 à 1.
 */
export function sdkClientOptions(apiKey: string, timeoutMs: number) {
  return {
    mistral: { apiKey, timeoutMs },
    openai: { apiKey, timeout: timeoutMs, maxRetries: AI_SDK_MAX_RETRIES },
    anthropic: { apiKey, timeout: timeoutMs, maxRetries: AI_SDK_MAX_RETRIES },
    google: { apiKey, httpOptions: { timeout: timeoutMs } },
  }
}
