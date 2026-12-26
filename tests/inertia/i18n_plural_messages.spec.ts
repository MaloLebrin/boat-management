import { mount } from '@vue/test-utils'
import { readdirSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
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
const BACKEND_NAMESPACES = new Set(['flash', 'marketing', 'validator', 'csv', 'featureFlags'])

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
  for (const [, name] of message.matchAll(/\{\s*(\w+)\s*,\s*plural\b/g)) vars[name] = String(count)
  return vars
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
})
