import { TAG_COLORS } from '#shared/constants/tags'
import type { TagColor } from '#shared/types/tag'

/** Nom affiché : rogné, espaces internes réduits à un seul. */
export function cleanTagName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/**
 * Clé d'unicité d'un tag dans son organisation : `Urgent`, `urgent` et
 * `URGENT ` sont le même tag, comme `Hivernage` et `hivernage` ou `Éte` et `ete`.
 *
 * La recomposition NFC finale garde la clé à la longueur du nom : sans elle,
 * NFD éclate une syllabe hangul en deux ou trois jamos et 40 caractères en
 * deviendraient 120, au-delà de la colonne `normalized_name` (40).
 */
export function normalizeTagName(raw: string): string {
  return cleanTagName(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .normalize('NFC')
    .toLowerCase()
}

/**
 * Couleur d'un tag créé à la volée, sans choix explicite : tirée du nom, pour
 * qu'un même nom retombe toujours sur la même couleur.
 */
export function defaultTagColor(name: string): TagColor {
  let hash = 0
  for (const char of normalizeTagName(name)) {
    hash = (hash * 31 + char.codePointAt(0)!) % 1_000_003
  }
  return TAG_COLORS[hash % TAG_COLORS.length]
}

/** Paires de lettres d'un nom normalisé ; un nom d'une lettre se compte lui-même. */
function letterPairs(name: string): Set<string> {
  const chars = [...normalizeTagName(name)]
  if (chars.length === 1) return new Set(chars)
  return new Set(chars.slice(1).map((char, index) => chars[index] + char))
}

/**
 * Noms de tag du plus proche au plus éloigné d'une saisie (coefficient de Dice
 * sur les paires de lettres) ; à égalité, l'ordre reçu est conservé.
 */
export function rankTagNames(input: string, names: readonly string[]): string[] {
  const wanted = letterPairs(input)
  const score = (name: string) => {
    const pairs = letterPairs(name)
    const common = [...pairs].filter((pair) => wanted.has(pair)).length
    return (2 * common) / (pairs.size + wanted.size || 1)
  }
  return names
    .map((name) => ({ name, score: score(name) }))
    .sort((a, b) => b.score - a.score)
    .map(({ name }) => name)
}
