import { test } from '@japa/runner'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AI_FEATURES } from '#shared/types/ai'

/**
 * Garde de la passerelle IA (#1064, audit A-07).
 *
 * Avant `AiGateway`, la séquence « contrôle de quota → `chat` →
 * `recordUsage` » était recopiée dans six fichiers, et rien n'empêchait un
 * septième d'oublier une des trois étapes — c'est-à-dire d'appeler un modèle
 * sans contrôle, ou sans émarger ce qu'il a consommé.
 *
 * On relit les sources de `app/` : un appel direct à un fournisseur, ou un
 * émargement de tokens ajouté demain hors de la passerelle, fait échouer ce
 * test. Le pendant comportemental est
 * `tests/integration/services/ai_gateway.spec.ts`.
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const APP = join(ROOT, 'app')

const GATEWAY = 'app/services/ai/ai_gateway.ts'
const AI_MODULE = 'app/services/ai/'
const ADAPTERS = 'app/services/ai/providers/'

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.name.endsWith('.ts') ? [path] : []
  })
}

const SOURCES = sourceFiles(APP).map((path) => ({
  file: relative(ROOT, path).replaceAll('\\', '/'),
  // Les commentaires citent librement les noms surveillés : on ne lit que le code.
  code: readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, ''),
}))

/** Fichiers dont le code contient `pattern`, hors de ceux qui y ont droit. */
function offenders(pattern: RegExp, allowed: (file: string) => boolean): string[] {
  return SOURCES.filter(({ file, code }) => !allowed(file) && pattern.test(code)).map(
    ({ file }) => file
  )
}

test.group('Passerelle IA — seul chemin vers un modèle (hygiène)', () => {
  test('la lecture des sources voit bien la passerelle et ses adaptateurs', ({ assert }) => {
    // Un test de grep qui ne lit rien passe toujours : on prouve d'abord
    // qu'il regarde au bon endroit.
    const files = SOURCES.map(({ file }) => file)
    assert.include(files, GATEWAY)
    assert.isAtLeast(files.filter((file) => file.startsWith(ADAPTERS)).length, 4)
  })

  test("l'ancienne façade `AiService` n'existe plus", ({ assert }) => {
    assert.isFalse(existsSync(join(ROOT, 'app/services/ai_service.ts')))
    assert.deepEqual(
      offenders(/#services\/ai_service['"]|\baiService\.chat\(/, () => false),
      []
    )
  })

  test('les SDK des fournisseurs ne sont importés que par leur adaptateur', ({ assert }) => {
    assert.deepEqual(
      offenders(
        /from\s+['"](@mistralai\/mistralai|@anthropic-ai\/sdk|openai|@google\/genai)['"]/,
        (file) => file.startsWith(ADAPTERS)
      ),
      []
    )
  })

  test('les adaptateurs et leur annuaire ne sortent pas de `app/services/ai/`', ({ assert }) => {
    assert.deepEqual(
      offenders(/#services\/ai\/(providers\/|ai_provider_registry)/, (file) =>
        file.startsWith(AI_MODULE)
      ),
      []
    )
  })

  test("seule la passerelle interroge l'annuaire et appelle un adaptateur", ({ assert }) => {
    assert.deepEqual(
      offenders(/\bAiProviderRegistry\b/, (file) => file.startsWith(AI_MODULE)),
      []
    )
    const gateway = SOURCES.find(({ file }) => file === GATEWAY)!
    assert.match(gateway.code, /adapter\.chat\(/)
    assert.deepEqual(
      offenders(/\badapter\.chat\(/, (file) => file === GATEWAY),
      []
    )
  })

  test('le quota de tokens des organisations n’est réservé et émargé que par la passerelle', ({
    assert,
  }) => {
    assert.deepEqual(
      offenders(
        /\.(reserveTokens|withReservedTokens|recordUsage|recordByokUsage|assertCanUseTokens)\(/,
        (file) => file === GATEWAY
      ),
      []
    )
  })

  test('le budget public de tokens n’est contrôlé et émargé que par la passerelle', ({
    assert,
  }) => {
    assert.deepEqual(
      offenders(/\.(assertDailyBudgetAvailable|recordTokens)\(/, (file) => file === GATEWAY),
      []
    )
  })

  test('la résolution de clé BYOK pour un appel ne se fait que dans la passerelle', ({
    assert,
  }) => {
    assert.deepEqual(
      offenders(/\.resolveActiveKey\(/, (file) => file === GATEWAY),
      []
    )
  })

  test('chaque feature IA déclarée a un site d’appel, et aucun site n’en invente', ({ assert }) => {
    const used = new Set<string>()
    for (const { code } of SOURCES) {
      for (const match of code.matchAll(/aiGateway\.(?:run|session)\([\s\S]{0,120}?'([a-z_]+)'/g)) {
        used.add(match[1])
      }
    }
    assert.sameMembers([...used], [...AI_FEATURES])
  })
})
