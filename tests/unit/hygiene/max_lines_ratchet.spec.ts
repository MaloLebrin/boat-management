import { test } from '@japa/runner'
import { ESLint } from 'eslint'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Cliquet sur la taille des composants Vue et des composables (#1065).
 *
 * `max-lines` n'était qu'un avertissement et `pnpm lint` n'a pas de
 * `--max-warnings` : la limite de 250 lignes annoncée par CLAUDE.md ne bloquait
 * rien. Elle est maintenant une erreur, avec une liste d'exceptions pour les
 * fichiers qui dépassaient déjà, chacun plafonné à sa taille du jour
 * (`eslint_max_lines.js`).
 *
 * Une liste d'exceptions qu'on peut allonger n'est pas une limite. Cette garde
 * tient le cliquet — on retire un fichier ou on baisse son plafond, jamais
 * l'inverse :
 *
 * - la liste ne contient que des fichiers de la référence figée ci-dessous ;
 * - aucun plafond ne dépasse celui de la référence ;
 * - un fichier listé qui est repassé sous la limite doit en être retiré, sinon
 *   il pourrait regrossir sans que rien ne le voie ;
 * - la règle ne se contourne pas par un `eslint-disable max-lines`.
 *
 * ⚠️ La référence est **recopiée ici**, elle n'est pas importée de la config :
 * ajouter une exception ou relever un plafond demande donc de modifier ce
 * test, ce qu'une revue voit. Même intention que
 * `tests/unit/hygiene/inertia_pages_covered.spec.ts` (#689).
 */

type Ceilings = Record<string, number>

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

/**
 * Référence figée au 2026-12-08 : fichier → plafond (lignes comptées par la
 * règle ce jour-là). **Ici, on ne fait que retirer des lignes ou baisser des
 * nombres.** Un nouveau fichier trop long se découpe, il ne s'ajoute pas.
 */
const FROZEN_VUE_EXCEPTIONS: Ceilings = {
  'inertia/components/boats/show/BoatShowTabContent.vue': 254,
  'inertia/pages/boats/engine_show.vue': 340,
  'inertia/pages/design_system.vue': 570,
  'inertia/pages/marketing/home.vue': 428,
  'inertia/pages/marketing/simulator.vue': 283,
}

const FROZEN_COMPOSABLE_EXCEPTIONS: Ceilings = {
  'inertia/composables/use_offline_queue.ts': 491,
}

interface MaxLinesConfig {
  VUE_MAX_LINES: number
  COMPOSABLE_MAX_LINES: number
  MAX_LINES_COUNTING: { skipBlankLines: boolean; skipComments: boolean }
  VUE_MAX_LINES_EXCEPTIONS: Ceilings
  COMPOSABLE_MAX_LINES_EXCEPTIONS: Ceilings
}

// Spécifieur non littéral : le module est un .js sans déclarations de types.
const configUrl = new URL('../../../eslint_max_lines.js', import.meta.url).href
const config = (await import(configUrl)) as MaxLinesConfig

const ALL_EXCEPTIONS: Ceilings = {
  ...config.VUE_MAX_LINES_EXCEPTIONS,
  ...config.COMPOSABLE_MAX_LINES_EXCEPTIONS,
}

// Même contrainte : `scripts/check_max_lines_ratchet.mjs` est un .mjs non typé.
const ratchetUrl = new URL('../../../scripts/check_max_lines_ratchet.mjs', import.meta.url).href
const { ratchetViolations } = (await import(ratchetUrl)) as {
  ratchetViolations: (base: Partial<MaxLinesConfig>, head: Partial<MaxLinesConfig>) => string[]
}

/** Analyse ESLint, config du dépôt chargée : lente au premier appel. */
const ESLINT_TIMEOUT = 60_000

const ERROR = 2

/** Répertoires jamais balayés : dépendances, sorties de build, dossiers cachés. */
const SKIPPED_DIRECTORIES = new Set(['node_modules', 'build', 'coverage', 'tmp'])

function added(listed: Ceilings, frozen: Ceilings): string[] {
  return Object.keys(listed).filter((file) => !(file in frozen))
}

function raised(listed: Ceilings, frozen: Ceilings): string[] {
  return Object.keys(listed).filter((file) => file in frozen && listed[file] > frozen[file])
}

/** Entrées de la référence que la config a dépassées : fichier retiré ou plafond baissé. */
function stale(listed: Ceilings, frozen: Ceilings): string[] {
  return Object.keys(frozen).filter((file) => !(file in listed) || listed[file] < frozen[file])
}

/**
 * Fichiers de la liste qui ne dépassent plus la limite. Le comptage est celui
 * d'ESLint lui-même (limite de base réappliquée aux fichiers exemptés), pas une
 * réimplémentation : un `.vue` compte ses commentaires de template autrement
 * qu'un `wc -l`.
 */
async function filesBackUnderLimit(files: string[], max: number): Promise<string[]> {
  // Liste vidée : c'est le but du cliquet, et ESLint refuse un `files` vide.
  if (files.length === 0) return []

  const eslint = new ESLint({
    cwd: ROOT,
    overrideConfig: [
      { files, rules: { 'max-lines': ['error', { max, ...config.MAX_LINES_COUNTING }] } },
    ],
  })
  const results = await eslint.lintFiles(files)
  return results
    .filter((result) => !result.messages.some((message) => message.ruleId === 'max-lines'))
    .map((result) => relative(ROOT, result.filePath).split(sep).join('/'))
}

/** Tous les fichiers du dépôt, hors dépendances, sorties de build et dossiers cachés. */
function repositoryFiles(directory = ROOT): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      return entry.name.startsWith('.') || SKIPPED_DIRECTORIES.has(entry.name)
        ? []
        : repositoryFiles(path)
    }
    return entry.isFile() ? [relative(ROOT, path).split(sep).join('/')] : []
  })
}

/** Fichiers soumis à la règle : tout `.vue` du dépôt et tout composable. */
function isSizeLimited(file: string): boolean {
  return file.endsWith('.vue') || (file.startsWith('inertia/composables/') && file.endsWith('.ts'))
}

test.group('Hygiene — max-lines is blocking and its exception list only shrinks', () => {
  test('the limits are the documented ones', ({ assert }) => {
    assert.equal(config.VUE_MAX_LINES, 250)
    assert.equal(config.COMPOSABLE_MAX_LINES, 250)
    assert.deepEqual(config.MAX_LINES_COUNTING, { skipBlankLines: true, skipComments: true })
  })

  test('no file is added to the exception lists', ({ assert }) => {
    const message =
      'Cliquet : on retire un fichier des exceptions de eslint_max_lines.js, on n’en ajoute pas. Découper le fichier.'
    assert.deepEqual(added(config.VUE_MAX_LINES_EXCEPTIONS, FROZEN_VUE_EXCEPTIONS), [], message)
    assert.deepEqual(
      added(config.COMPOSABLE_MAX_LINES_EXCEPTIONS, FROZEN_COMPOSABLE_EXCEPTIONS),
      [],
      message
    )
  })

  test('no ceiling is raised', ({ assert }) => {
    const message =
      'Cliquet : un fichier exempté ne grossit pas. On baisse son plafond, on ne le relève pas — extraire le code ajouté.'
    assert.deepEqual(raised(config.VUE_MAX_LINES_EXCEPTIONS, FROZEN_VUE_EXCEPTIONS), [], message)
    assert.deepEqual(
      raised(config.COMPOSABLE_MAX_LINES_EXCEPTIONS, FROZEN_COMPOSABLE_EXCEPTIONS),
      [],
      message
    )
  })

  test('the frozen reference follows the exception lists down', ({ assert }) => {
    const message =
      'Fichier retiré ou plafond baissé dans eslint_max_lines.js : reporter le changement dans la référence figée de ce test, sinon il pourrait être annulé.'
    assert.deepEqual(stale(config.VUE_MAX_LINES_EXCEPTIONS, FROZEN_VUE_EXCEPTIONS), [], message)
    assert.deepEqual(
      stale(config.COMPOSABLE_MAX_LINES_EXCEPTIONS, FROZEN_COMPOSABLE_EXCEPTIONS),
      [],
      message
    )
  })

  test('every exempted file still exists', ({ assert }) => {
    assert.deepEqual(
      Object.keys(ALL_EXCEPTIONS).filter((file) => !existsSync(join(ROOT, file))),
      [],
      'Fichier supprimé ou renommé : le retirer des exceptions (un renommage ne transfère pas l’exemption).'
    )
  })

  test('every ceiling is above the limit it exempts from', ({ assert }) => {
    for (const [file, ceiling] of Object.entries(config.VUE_MAX_LINES_EXCEPTIONS)) {
      assert.isAbove(ceiling, config.VUE_MAX_LINES, file)
    }
    for (const [file, ceiling] of Object.entries(config.COMPOSABLE_MAX_LINES_EXCEPTIONS)) {
      assert.isAbove(ceiling, config.COMPOSABLE_MAX_LINES, file)
    }
  })

  test('every exempted Vue file is still over the limit', async ({ assert }) => {
    assert.deepEqual(
      await filesBackUnderLimit(Object.keys(config.VUE_MAX_LINES_EXCEPTIONS), config.VUE_MAX_LINES),
      [],
      'Fichier repassé sous la limite : le retirer de VUE_MAX_LINES_EXCEPTIONS et de la référence de ce test.'
    )
  }).timeout(ESLINT_TIMEOUT)

  test('every exempted composable is still over the limit', async ({ assert }) => {
    assert.deepEqual(
      await filesBackUnderLimit(
        Object.keys(config.COMPOSABLE_MAX_LINES_EXCEPTIONS),
        config.COMPOSABLE_MAX_LINES
      ),
      [],
      'Fichier repassé sous la limite : le retirer de COMPOSABLE_MAX_LINES_EXCEPTIONS et de la référence de ce test.'
    )
  }).timeout(ESLINT_TIMEOUT)

  test('the resolved ESLint config makes max-lines an error everywhere', async ({ assert }) => {
    const eslint = new ESLint({ cwd: ROOT })
    const expectations: [string, number][] = [
      ['inertia/components/base/BaseButton.vue', config.VUE_MAX_LINES],
      ['inertia/pages/some_new_page.vue', config.VUE_MAX_LINES],
      ['resources/somewhere_else/Stray.vue', config.VUE_MAX_LINES],
      ['inertia/composables/use_t.ts', config.COMPOSABLE_MAX_LINES],
      ['inertia/composables/nested/use_new_thing.ts', config.COMPOSABLE_MAX_LINES],
      ...Object.entries(ALL_EXCEPTIONS),
    ]

    for (const [file, max] of expectations) {
      const resolved = await eslint.calculateConfigForFile(join(ROOT, file))
      const rule: unknown = resolved.rules?.['max-lines']
      assert.deepEqual(
        rule,
        [ERROR, { max, ...config.MAX_LINES_COUNTING }],
        `max-lines for ${file}`
      )
    }
  }).timeout(ESLINT_TIMEOUT)

  test('max-lines is never switched off by an eslint-disable comment', ({ assert }) => {
    const offenders = repositoryFiles()
      .filter(isSizeLimited)
      .filter((file) =>
        /eslint-disable[^\n]*\bmax-lines\b/.test(readFileSync(join(ROOT, file), 'utf8'))
      )
    assert.deepEqual(
      offenders,
      [],
      'Pas de `eslint-disable max-lines` : découper le fichier au lieu de désactiver la règle.'
    )
  })
})

/**
 * Comparaison à la branche de base (`scripts/check_max_lines_ratchet.mjs`,
 * lancé par le job `lint` de la CI). La référence figée ci-dessus vit dans ce
 * fichier, qu'une PR peut réécrire ; celle de la branche de base, non.
 */
test.group('Hygiene — max-lines ratchet against the base branch', () => {
  const base: Partial<MaxLinesConfig> = {
    VUE_MAX_LINES: 250,
    COMPOSABLE_MAX_LINES: 250,
    VUE_MAX_LINES_EXCEPTIONS: { 'inertia/pages/a.vue': 300, 'inertia/pages/b.vue': 400 },
    COMPOSABLE_MAX_LINES_EXCEPTIONS: { 'inertia/composables/use_a.ts': 491 },
  }

  test('an unchanged config is accepted', ({ assert }) => {
    assert.deepEqual(ratchetViolations(base, base), [])
  })

  test('removing a file, lowering a ceiling or lowering a limit is accepted', ({ assert }) => {
    assert.deepEqual(
      ratchetViolations(base, {
        VUE_MAX_LINES: 200,
        COMPOSABLE_MAX_LINES: 250,
        VUE_MAX_LINES_EXCEPTIONS: { 'inertia/pages/b.vue': 350 },
        COMPOSABLE_MAX_LINES_EXCEPTIONS: {},
      }),
      []
    )
  })

  test('an added exception is refused', ({ assert }) => {
    const violations = ratchetViolations(base, {
      ...base,
      COMPOSABLE_MAX_LINES_EXCEPTIONS: {
        ...base.COMPOSABLE_MAX_LINES_EXCEPTIONS,
        'inertia/composables/use_new.ts': 260,
      },
    })
    assert.lengthOf(violations, 1)
    assert.include(violations[0], 'inertia/composables/use_new.ts ajouté')
  })

  test('a raised ceiling is refused', ({ assert }) => {
    const violations = ratchetViolations(base, {
      ...base,
      VUE_MAX_LINES_EXCEPTIONS: { 'inertia/pages/a.vue': 301, 'inertia/pages/b.vue': 400 },
    })
    assert.lengthOf(violations, 1)
    assert.include(violations[0], 'inertia/pages/a.vue relevé de 300 à 301')
  })

  test('a raised limit is refused', ({ assert }) => {
    const violations = ratchetViolations(base, { ...base, COMPOSABLE_MAX_LINES: 400 })
    assert.deepEqual(violations, ['COMPOSABLE_MAX_LINES relevée de 250 à 400'])
  })

  test('a file moved from one list to the other is refused', ({ assert }) => {
    const violations = ratchetViolations(base, {
      ...base,
      VUE_MAX_LINES_EXCEPTIONS: { 'inertia/pages/b.vue': 400 },
      COMPOSABLE_MAX_LINES_EXCEPTIONS: {
        'inertia/composables/use_a.ts': 491,
        'inertia/pages/a.vue': 300,
      },
    })
    assert.lengthOf(violations, 1)
  })

  test('the current config respects the ratchet against the frozen reference', ({ assert }) => {
    assert.deepEqual(
      ratchetViolations(
        {
          VUE_MAX_LINES: 250,
          COMPOSABLE_MAX_LINES: 250,
          VUE_MAX_LINES_EXCEPTIONS: FROZEN_VUE_EXCEPTIONS,
          COMPOSABLE_MAX_LINES_EXCEPTIONS: FROZEN_COMPOSABLE_EXCEPTIONS,
        },
        config
      ),
      []
    )
  })
})
