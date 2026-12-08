import { AiInvalidResponseError } from '#exceptions/ai_errors'
import vine, { errors } from '@vinejs/vine'
import type { LlmValidator, WithNulls } from '#shared/types/ai'
import type { SchemaTypes } from '@vinejs/vine/types'
import { DateTime } from 'luxon'

/**
 * Lecture des sorties de modèle (#1064, audit A-07).
 *
 * Un modèle ne renvoie pas un JSON fiable : du texte autour, un champ absent,
 * un nombre écrit en chaîne. Chaque parseur suit donc le même chemin —
 * extraire le JSON du texte brut, puis le valider par un schéma VineJS — et
 * toute sortie non conforme devient une `AiInvalidResponseError` : rien n'est
 * persisté (invariant #602/#634). Les schémas vivent dans
 * `app/validators/ai_output.ts`.
 */

const CLOSERS = { '{': '}', '[': ']' } as const

/**
 * Fin du bloc JSON équilibré qui commence à `start`, en ignorant les
 * délimiteurs écrits dans une chaîne — `null` si le bloc n'est jamais fermé.
 */
function balancedEnd(raw: string, start: number): number | null {
  const stack: string[] = []
  let inString = false
  for (let i = start; i < raw.length; i++) {
    const char = raw[i]
    if (inString) {
      if (char === '\\') i++
      else if (char === '"') inString = false
    } else if (char === '"') {
      inString = true
    } else if (char === '{' || char === '[') {
      stack.push(CLOSERS[char])
    } else if (char === '}' || char === ']') {
      if (stack.pop() !== char) return null
      if (stack.length === 0) return i
    }
  }
  return null
}

/**
 * Premier bloc JSON parsable ouvert par `opener`. Un modèle entoure souvent sa
 * réponse de texte, et ce texte peut contenir lui-même des accolades
 * (« voir {fiche} ») : on essaie chaque bloc équilibré dans l'ordre, au lieu
 * d'aller de la première accolade à la dernière. Sans bloc parsable, le texte
 * entier est tenté tel quel.
 */
function parseJson(raw: string, opener: '{' | '[', what: string): unknown {
  for (let start = raw.indexOf(opener); start !== -1; start = raw.indexOf(opener, start + 1)) {
    const end = balancedEnd(raw, start)
    if (end === null) continue
    try {
      return JSON.parse(raw.slice(start, end + 1))
    } catch {
      // Bloc équilibré mais pas du JSON (« {fiche} ») : on passe au suivant.
    }
  }
  try {
    return JSON.parse(raw.trim())
  } catch {
    throw new AiInvalidResponseError(`${what} is not valid JSON`)
  }
}

/** Premier objet JSON du texte brut ; lève si le texte n'en contient aucun. */
export function extractLlmJsonObject(raw: string, what: string): Record<string, unknown> {
  const parsed = parseJson(raw, '{', what)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AiInvalidResponseError(`${what} is not a JSON object`)
  }
  return parsed as Record<string, unknown>
}

/** Premier tableau JSON du texte brut ; lève si le texte n'en contient aucun. */
export function extractLlmJsonArray(raw: string, what: string): unknown[] {
  const parsed = parseJson(raw, '[', what)
  if (!Array.isArray(parsed)) {
    throw new AiInvalidResponseError(`${what} is not a JSON array`)
  }
  return parsed
}

/**
 * Valide `data` contre un schéma de sortie. Une erreur de validation devient
 * une `AiInvalidResponseError` dont le message nomme le champ et la règle en
 * défaut — message technique, journalisé, jamais montré à l'utilisateur (les
 * contrôleurs affichent leur propre texte traduit).
 */
export async function validateLlmOutput<T>(
  validator: LlmValidator<T>,
  data: unknown,
  what: string
): Promise<T> {
  try {
    return await validator.validate(data)
  } catch (error) {
    if (error instanceof errors.E_VALIDATION_ERROR) {
      const [first] = error.messages as { field: string; rule: string }[]
      throw new AiInvalidResponseError(
        first ? `${what} is invalid: ${first.field} (${first.rule})` : `${what} is invalid`
      )
    }
    throw error
  }
}

/**
 * `vine.compile(vine.object(properties))`, dont la sortie porte `null` pour
 * chaque champ optionnel absent.
 */
export function compileLlmObject<P extends Record<string, SchemaTypes>>(properties: P) {
  const validator = vine.compile(vine.object(properties))
  const keys = Object.keys(properties)
  type Output = Awaited<ReturnType<typeof validator.validate>>
  async function validate(data: unknown): Promise<WithNulls<Output>> {
    const output = (await validator.validate(data)) as Record<string, unknown>
    for (const key of keys) output[key] ??= null
    return output as WithNulls<Output>
  }
  return { validate }
}

/** Texte requis, rogné et non vide. */
export const llmText = () => vine.string().trim().minLength(1)

/** Texte facultatif : absent, `null` ou vide après rognage → `null`. */
export const llmOptionalText = () =>
  vine
    .string()
    .trim()
    .transform((value) => (value && value.length > 0 ? value : null))
    .nullable()
    .optional()

/** Identifiant : entier strictement positif, jamais une chaîne numérique. */
export const llmId = () => vine.number({ strict: true }).withoutDecimals().positive()

export const llmOptionalId = () => llmId().nullable().optional()

/** Quantité strictement positive, décimales admises (litres, heures, milles). */
export const llmOptionalAmount = () =>
  vine.number({ strict: true }).positive().nullable().optional()

/**
 * Date/heure ISO validée avec le MÊME parseur que l'écriture (`DateTime.fromISO`) :
 * `Date.parse` accepte « 2026-09-07 14:30 » ou « 07/09/2026 », que Luxon
 * rejette — une proposition qui casserait à la confirmation. Une chaîne vide
 * est laissée aux règles `minLength` / `llmOptionalText`.
 */
const luxonIsoRule = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string' || value.length === 0) return
  if (!DateTime.fromISO(value).isValid) {
    field.report('The {{ field }} field must be an ISO date', 'luxonIso', field)
  }
})

export const llmIsoDate = () => llmText().use(luxonIsoRule())

export const llmOptionalIsoDate = () =>
  vine
    .string()
    .trim()
    .use(luxonIsoRule())
    .transform((value) => (value && value.length > 0 ? value : null))
    .nullable()
    .optional()

/**
 * Vocabulaire fermé, mais toléré : une valeur hors liste devient `null` au
 * lieu de faire échouer la réponse — un petit modèle se trompe parfois de
 * mot, la proposition reste exploitable.
 */
export const llmLenientEnum = <T extends string>(allowed: readonly T[]) =>
  vine
    .any()
    .transform((value): T | null =>
      typeof value === 'string' && (allowed as readonly string[]).includes(value)
        ? (value as T)
        : null
    )
    .optional()

function usableTexts(values: unknown[]): string[] {
  return values
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .map((value) => value.trim())
}

const hasUsableTextRule = vine.createRule((value, _options, field) => {
  if (Array.isArray(value) && usableTexts(value).length === 0) {
    field.report('The {{ field }} field has no usable text', 'usableTexts', field)
  }
})

/**
 * Liste de textes (causes d'un diagnostic) : les entrées vides ou non
 * textuelles sont ignorées, mais il en faut au moins une exploitable. VineJS
 * n'offre pas de `transform` sur un tableau : l'appelant passe la sortie à
 * `toUsableTexts`.
 */
export const llmTextList = () =>
  vine.array(vine.any().nullable().optional()).use(hasUsableTextRule())

export function toUsableTexts(values: unknown[]): string[] {
  return usableTexts(values)
}
