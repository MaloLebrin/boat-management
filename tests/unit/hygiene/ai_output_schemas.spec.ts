import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Sorties de modèle validées par schéma (#1064, audit A-07).
 *
 * Avant, chaque parseur relisait le JSON du modèle avec ses propres fonctions
 * de coercition (`toId`, `toNullableString`…), chacune avec ses écarts. Les
 * prompts et leurs parseurs vivent désormais dans `app/ai/prompts/`, et tout
 * parseur passe par `#ai/llm_output` (extraction + schéma VineJS de
 * `#validators/ai_output`). On relit les sources pour que ça le reste.
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const PROMPTS = join(ROOT, 'app/ai/prompts')

const promptFiles = readdirSync(PROMPTS).filter((name) => name.endsWith('.ts'))

function code(file: string): string {
  return readFileSync(join(PROMPTS, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
}

test.group('Sorties IA — schémas VineJS (hygiène)', () => {
  test('la lecture des sources voit bien les modules de prompts', ({ assert }) => {
    // Un test de grep qui ne lit rien passe toujours : on prouve d'abord qu'il
    // regarde au bon endroit, sans figer le nombre de modules.
    assert.include(promptFiles, 'assistant_prompt.ts')
  })

  test('plus aucun module *_prompt_service.ts dans app/services', ({ assert }) => {
    const leftovers = readdirSync(join(ROOT, 'app/services')).filter((name) =>
      name.endsWith('_prompt_service.ts')
    )
    assert.deepEqual(leftovers, [])
  })

  test('aucun parseur de prompt ne lit le JSON du modèle à la main', ({ assert }) => {
    const offenders = promptFiles.filter((file) => /\bJSON\.parse\(/.test(code(file)))
    assert.deepEqual(offenders, [])
  })

  test('chaque module qui expose un parseur passe par #ai/llm_output', ({ assert }) => {
    // Tout symbole exporté `parse*`, quelle que soit sa forme : fonction
    // (async ou non), constante fléchée, ou réexport.
    const exportsParser =
      /export\s+(?:async\s+)?(?:function|const|let)\s+parse\w*|export\s*\{[^}]*\bparse\w*/
    const parsers = promptFiles.filter((file) => exportsParser.test(code(file)))
    assert.include(parsers, 'assistant_prompt.ts')
    const offenders = parsers.filter((file) => !code(file).includes("from '#ai/llm_output'"))
    assert.deepEqual(offenders, [])
  })
})
