import { computed } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'

type Vars = Record<string, string | number>

/** Début d'un pluriel ICU : `{count, plural,`. */
const PLURAL_HEAD_RE = /\{\s*(\w+)\s*,\s*plural\s*,/g
/** Début d'une branche : valeur exacte (`=0 {`) ou catégorie (`one {`). */
const PLURAL_SELECTOR_RE = /\s*(=\d+|\w+)\s*\{/y

/** Position de l'accolade qui ferme celle ouverte juste avant `from`, ou -1. */
function findClosingBrace(str: string, from: number): number {
  let depth = 1
  for (let i = from; i < str.length; i++) {
    if (str[i] === '{') depth++
    else if (str[i] === '}' && --depth === 0) return i
  }
  return -1
}

/** Branches d'un pluriel, ou `null` si le texte n'est pas une suite de branches. */
function parsePluralBranches(body: string): Record<string, string> | null {
  const branches: Record<string, string> = {}
  let position = 0
  while (body.slice(position).trim() !== '') {
    PLURAL_SELECTOR_RE.lastIndex = position
    const selector = PLURAL_SELECTOR_RE.exec(body)
    if (!selector) return null
    const start = PLURAL_SELECTOR_RE.lastIndex
    const end = findClosingBrace(body, start)
    if (end === -1) return null
    branches[selector[1]] = body.slice(start, end)
    position = end + 1
  }
  return position > 0 ? branches : null
}

/**
 * Remplace chaque pluriel par sa branche ; une branche peut contenir des
 * variables (interpolées ensuite) ou un autre pluriel. `hash` est la valeur de
 * `#` dans la branche en cours — absente hors pluriel, où `#` est un caractère
 * ordinaire. Un pluriel mal formé est laissé tel quel.
 */
function resolvePlurals(str: string, vars: Vars, locale: string, hash?: string): string {
  const text = (part: string) => (hash === undefined ? part : part.replaceAll('#', hash))
  let result = ''
  let position = 0
  for (const head of str.matchAll(PLURAL_HEAD_RE)) {
    // Pluriel imbriqué dans une branche déjà traitée.
    if (head.index < position) continue
    const start = head.index + head[0].length
    const end = findClosingBrace(str, start)
    const branches = end === -1 ? null : parsePluralBranches(str.slice(start, end))
    if (!branches) continue

    const count = Number(vars[head[1]] ?? 0)
    const category = new Intl.PluralRules(locale).select(count)
    const branch = branches[`=${count}`] ?? branches[category] ?? branches.other ?? ''
    result += text(str.slice(position, head.index))
    result += resolvePlurals(branch, vars, locale, String(count))
    position = end + 1
  }
  return result + text(str.slice(position))
}

function interpolate(str: string, vars?: Vars): string {
  if (!vars) return str
  return str.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? `{${key}}`))
}

export function useT() {
  const shared = useSharedProps()

  // `appT` peut manquer : prop partagée simple, absente d'un rendu sans i18n
  // (page d'erreur précoce, montage de test) — `t()` rend alors la clé.
  const appT = computed<Record<string, string> | undefined>(() => shared.value.appT)
  const locale = computed(() => shared.value.locale ?? 'en')

  function t(key: string, vars?: Vars): string {
    const raw = appT.value?.[key]
    if (typeof raw !== 'string') return key
    const withPlurals = vars ? resolvePlurals(raw, vars, locale.value) : raw
    return interpolate(withPlurals, vars)
  }

  return { t, locale }
}
