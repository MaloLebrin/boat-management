import { mount } from '@vue/test-utils'
import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { defineComponent } from 'vue'
import { describe, expect, test, vi } from 'vitest'

vi.mock('@inertiajs/vue3', async () => {
  const actual = await vi.importActual<typeof import('@inertiajs/vue3')>('@inertiajs/vue3')
  return { ...actual, usePage: vi.fn() }
})

import { usePage } from '@inertiajs/vue3'
import { useT } from '../../inertia/composables/use_t'

/**
 * Issue #1278 — des pluriels ICU s'affichaient bruts parce que `t()` ne savait
 * lire ni `=0 {…}`, ni une variable dans une branche. Ce garde-fou passe les
 * vraies traductions servies au navigateur dans `t()` : une tournure ICU que
 * l'analyse ne couvre pas échoue ici, pas à l'écran.
 */

// Vitest est lancé depuis la racine du projet (cf. `vitest.config.ts`).
const LANG_DIR = join(process.cwd(), 'resources/lang')

// Namespaces backend-only, exclus de `appT` par InertiaMiddleware.
const BACKEND_NAMESPACES = new Set([
  'flash',
  'marketing',
  'validator',
  'csv',
  'featureFlags',
  'emails',
])

const COUNTS = [0, 1, 2, 5, 1200]

function flatten(value: unknown, prefix: string, out: Record<string, string>) {
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) flatten(child, `${prefix}.${key}`, out)
  } else if (typeof value === 'string') {
    out[prefix] = value
  }
}

function loadClientMessages(locale: string): Record<string, string> {
  const messages: Record<string, string> = {}
  for (const file of readdirSync(join(LANG_DIR, locale))) {
    const namespace = file.slice(0, -'.json'.length)
    if (extname(file) !== '.json' || BACKEND_NAMESPACES.has(namespace)) continue
    flatten(JSON.parse(readFileSync(join(LANG_DIR, locale, file), 'utf8')), namespace, messages)
  }
  return messages
}

function mountT(appT: Record<string, string>, locale: string) {
  vi.mocked(usePage).mockReturnValue({ props: { appT, locale } } as unknown as ReturnType<
    typeof usePage
  >)
  let result: ReturnType<typeof useT> | undefined
  mount(
    defineComponent({
      setup() {
        result = useT()
        return {}
      },
      template: '<div />',
    })
  )
  return result!.t
}

/** Toutes les variables du message : les compteurs à `count`, les autres à un texte neutre. */
function varsFor(message: string, count: number): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const [, name] of message.matchAll(/\{(\w+)\}/g)) vars[name] = 'valeur'
  for (const name of countersOf(message)) vars[name] = String(count)
  return vars
}

/** Compteurs du message : `{count, plural, …}` → `count`. */
function countersOf(message: string): string[] {
  return [...message.matchAll(/\{\s*(\w+)\s*,\s*plural\b/g)].map((match) => match[1])
}

/**
 * Variables qu'un appel doit fournir : les compteurs, et les `{variable}` qui
 * subsistent quand on ne passe qu'eux. Lire le message ne suffirait pas : dans
 * `one {boat}`, `boat` est un texte, pas une variable.
 */
function requiredVars(t: ReturnType<typeof useT>['t'], key: string, message: string): string[] {
  const required = new Set(countersOf(message))
  for (const count of COUNTS) {
    const counters = Object.fromEntries(countersOf(message).map((name) => [name, count]))
    for (const [, name] of t(key, counters).matchAll(/\{(\w+)\}/g)) required.add(name)
  }
  return [...required]
}

/** Texte de `start` jusqu'à la parenthèse qui ferme l'appel `t(` en cours. */
function restOfCall(source: string, start: number): string {
  let depth = 1
  let end = start
  for (; end < source.length && depth > 0; end++) {
    if (source[end] === '(') depth++
    else if (source[end] === ')') depth--
  }
  return source.slice(start, end)
}

function sourceFiles(): string[] {
  return readdirSync(join(process.cwd(), 'inertia'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && ['.ts', '.vue'].includes(extname(entry.name)))
    .map((entry) => join(entry.parentPath, entry.name))
}

describe('i18n — pluriels ICU servis au navigateur (#1278)', () => {
  for (const locale of ['en', 'fr']) {
    const messages = loadClientMessages(locale)
    const plurals = Object.entries(messages).filter(([, message]) => /,\s*plural\b/.test(message))

    test(`des clés à pluriel sont bien collectées en ${locale}`, () => {
      expect(plurals.length).toBeGreaterThan(100)
    })

    test(`aucune syntaxe ICU ne reste après résolution en ${locale}`, () => {
      const t = mountT(messages, locale)
      const unresolved = plurals.flatMap(([key, message]) =>
        COUNTS.map((count) => ({ count, text: t(key, varsFor(message, count)) }))
          .filter(({ text }) => text.trim() === '' || /[{}#]|\bplural\b/.test(text))
          .map(({ count, text }) => `${key} (${count}) → ${text}`)
      )

      expect(unresolved).toEqual([])
    })
  }

  /**
   * Un pluriel reste brut aussi quand l'appel oublie ses variables. Seules les
   * clés littérales sont vues : une clé composée (`t(`a.${b}`)`) échappe au test.
   */
  test('les appels à clé littérale passent les variables du pluriel', () => {
    const messages = loadClientMessages('fr')
    const t = mountT(messages, 'fr')
    const missing: string[] = []
    let calls = 0

    for (const file of sourceFiles()) {
      const source = readFileSync(file, 'utf8')
      for (const match of source.matchAll(/'([\w-]+(?:\.[\w-]+)+)'/g)) {
        const key = match[1]
        const message = messages[key]
        if (message === undefined || countersOf(message).length === 0) continue
        calls++
        const args = restOfCall(source, match.index + match[0].length)
        const absent = requiredVars(t, key, message).filter(
          (name) => !new RegExp(`[{,\\s]${name}\\s*[:,}]`).test(args)
        )
        if (absent.length > 0) {
          missing.push(`${key} (${relative(process.cwd(), file)}) : ${absent.join(', ')}`)
        }
      }
    }

    expect(calls).toBeGreaterThan(50)
    expect(missing).toEqual([])
  })
})
