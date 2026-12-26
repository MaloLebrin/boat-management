import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { describe, expect, test } from 'vitest'

/**
 * Issue #459 — « pwa.install » et « offline.banner » s'affichaient en clair dans
 * l'UI : les clés vivent dans `common.json`, `appT` les expose donc préfixées
 * (`common.pwa.install`), mais les composants appelaient `t('pwa.install')`.
 * `useT` renvoie la clé brute quand elle n'existe pas — aucun test ne le voyait
 * parce que chaque spec mockait `appT` avec la clé telle qu'appelée.
 *
 * Ce garde-fou lit les vraies traductions et vérifie que chaque clé littérale
 * passée à `t()` dans `inertia/` résout dans les deux locales — sans exemption,
 * et sans écarter les clés sans namespace : `t('loading')` y échappait (#1291).
 */

// Vitest est lancé depuis la racine du projet (cf. `vitest.config.ts`).
const ROOT = process.cwd()

// Namespaces backend-only, exclus de `appT` par InertiaMiddleware.
const BACKEND_NAMESPACES = new Set([
  'flash',
  'marketing',
  'validator',
  'csv',
  'featureFlags',
  'emails',
])

const LOCALES = ['en', 'fr'] as const

function flatten(value: unknown, prefix: string, out: Set<string>) {
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out)
    }
    return
  }
  out.add(prefix)
}

function loadLocaleKeys(locale: string): Set<string> {
  const dir = join(ROOT, 'resources/lang', locale)
  const keys = new Set<string>()
  for (const file of readdirSync(dir)) {
    if (extname(file) !== '.json') continue
    const namespace = file.slice(0, -'.json'.length)
    if (BACKEND_NAMESPACES.has(namespace)) continue
    flatten(JSON.parse(readFileSync(join(dir, file), 'utf8')), namespace, keys)
  }
  return keys
}

function listSourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) {
      files.push(...listSourceFiles(path))
    } else if (['.ts', '.vue'].includes(extname(path))) {
      files.push(path)
    }
  }
  return files
}

/**
 * Clés littérales `t('…')` — la clé doit être suivie de `,` ou `)` pour écarter
 * les clés dynamiques (`t('planning.taskKind.' + kind)`, template literals).
 */
const LITERAL_KEY_RE = /\bt\(\s*'([^'\n]+)'\s*[,)]/g

/** Les deux branches littérales d'un ternaire : `t(cond ? 'a.b' : 'a.c')`. */
const TERNARY_KEYS_RE = /\bt\([^()]*?\?\s*'([^'\n]+)'\s*:\s*'([^'\n]+)'\s*[,)]/g

function extractKeys(source: string): string[] {
  return [LITERAL_KEY_RE, TERNARY_KEYS_RE].flatMap((pattern) =>
    [...source.matchAll(pattern)].flatMap((match) => match.slice(1))
  )
}

function collectUsedKeys(): Map<string, string[]> {
  const used = new Map<string, string[]>()
  for (const file of listSourceFiles(join(ROOT, 'inertia'))) {
    const path = relative(ROOT, file)
    for (const key of extractKeys(readFileSync(file, 'utf8'))) {
      const files = used.get(key) ?? []
      if (!files.includes(path)) files.push(path)
      used.set(key, files)
    }
  }
  return used
}

describe('i18n — clés t() préfixées par leur namespace', () => {
  const usedKeys = collectUsedKeys()

  test('des clés sont bien collectées dans inertia/', () => {
    expect(usedKeys.size).toBeGreaterThan(100)
  })

  test('les clés littérales sont extraites, y compris dans un ternaire', () => {
    expect(extractKeys("t('loading') t('a.b', { n })")).toEqual(['loading', 'a.b'])
    expect(extractKeys("t(kind === 'x' ? 'a.b' : 'a.c')")).toEqual(['a.b', 'a.c'])
    expect(extractKeys("t('a.' + kind) t(`a.${kind}`) format('a.b')")).toEqual([])
  })

  for (const locale of LOCALES) {
    test(`toute clé t() littérale résout en ${locale}`, () => {
      const available = loadLocaleKeys(locale)
      const unresolved = [...usedKeys.entries()]
        .filter(([key]) => !available.has(key))
        .map(([key, files]) => `${key} (${files.join(', ')})`)

      expect(unresolved).toEqual([])
    })
  }

  test('les clés de #459 résolvent dans les deux locales', () => {
    for (const locale of LOCALES) {
      const available = loadLocaleKeys(locale)
      expect(available.has('common.pwa.install')).toBe(true)
      expect(available.has('common.offline.banner')).toBe(true)
    }
    expect(usedKeys.has('pwa.install')).toBe(false)
    expect(usedKeys.has('offline.banner')).toBe(false)
  })
})
