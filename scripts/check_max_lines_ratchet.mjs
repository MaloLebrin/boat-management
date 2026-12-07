/**
 * Cliquet `max-lines` comparé à la branche de base (#1065).
 *
 * `tests/unit/hygiene/max_lines_ratchet.spec.ts` compare la liste d'exceptions
 * de `eslint_max_lines.js` à une référence recopiée dans le test. Une PR peut
 * donc allonger la liste en modifiant les deux fichiers ensemble : seul un
 * relecteur le verrait.
 *
 * Ce script ferme ce trou. Il lit `eslint_max_lines.js` **tel qu'il est sur la
 * branche de base** et refuse toute PR qui, par rapport à elle, ajoute un
 * fichier exempté, relève un plafond ou relève une limite. La référence n'est
 * plus un fichier que la PR peut réécrire.
 *
 * Usage (job `lint` de la CI, sur les pull requests) :
 *   git fetch --depth=1 origin "$BASE_REF"
 *   node scripts/check_max_lines_ratchet.mjs FETCH_HEAD
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CONFIG_FILE = 'eslint_max_lines.js'

const LIMITS = ['VUE_MAX_LINES', 'COMPOSABLE_MAX_LINES']
const EXCEPTION_LISTS = ['VUE_MAX_LINES_EXCEPTIONS', 'COMPOSABLE_MAX_LINES_EXCEPTIONS']

/**
 * Entorses au cliquet entre la config de la branche de base et celle de la PR.
 * Retirer un fichier, baisser un plafond ou baisser une limite n'en est pas une.
 *
 * @param {Record<string, unknown>} base
 * @param {Record<string, unknown>} head
 * @returns {string[]}
 */
export function ratchetViolations(base, head) {
  const violations = []

  for (const limit of LIMITS) {
    if (head[limit] > base[limit]) {
      violations.push(`${limit} relevée de ${base[limit]} à ${head[limit]}`)
    }
  }

  for (const list of EXCEPTION_LISTS) {
    const baseCeilings = base[list] ?? {}
    for (const [file, ceiling] of Object.entries(head[list] ?? {})) {
      if (!(file in baseCeilings)) {
        violations.push(`${list} : ${file} ajouté aux exceptions`)
      } else if (ceiling > baseCeilings[file]) {
        violations.push(`${list} : plafond de ${file} relevé de ${baseCeilings[file]} à ${ceiling}`)
      }
    }
  }

  return violations
}

/**
 * Contenu de `eslint_max_lines.js` à la révision donnée, ou `null` si le
 * fichier n'y existe pas (branche de base antérieure à #1065).
 *
 * @param {string} ref
 * @returns {string | null}
 */
function configSourceAt(ref) {
  try {
    return execFileSync('git', ['show', `${ref}:${CONFIG_FILE}`], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    return null
  }
}

/**
 * @param {string} source
 * @returns {Promise<Record<string, unknown>>}
 */
async function importSource(source) {
  const directory = mkdtempSync(join(tmpdir(), 'max-lines-ratchet-'))
  try {
    const file = join(directory, 'base.mjs')
    writeFileSync(file, source)
    return { ...(await import(pathToFileURL(file).href)) }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

// `process.argv[1]` est absent quand le module est importé par un test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ref = process.argv[2]
  if (!ref) {
    process.stderr.write('Usage : node scripts/check_max_lines_ratchet.mjs <révision de base>\n')
    process.exit(2)
  }

  // Révision introuvable : échec, pas « rien à comparer » — sinon un fetch raté
  // désactiverait la garde en silence.
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
      cwd: ROOT,
      stdio: 'ignore',
    })
  } catch {
    process.stderr.write(`Révision de base introuvable : ${ref}\n`)
    process.exit(2)
  }

  const baseSource = configSourceAt(ref)
  if (baseSource === null) {
    process.stdout.write(`${CONFIG_FILE} absent de ${ref} : rien à comparer.\n`)
    process.exit(0)
  }

  const base = await importSource(baseSource)
  const head = { ...(await import(pathToFileURL(join(ROOT, CONFIG_FILE)).href)) }
  const violations = ratchetViolations(base, head)

  if (violations.length > 0) {
    process.stderr.write(
      [
        `Cliquet max-lines rompu par rapport à ${ref} :`,
        ...violations.map((violation) => `  - ${violation}`),
        'On retire un fichier des exceptions ou on baisse un plafond, jamais l’inverse : découper le fichier.',
        '',
      ].join('\n')
    )
    process.exit(1)
  }

  process.stdout.write(`Cliquet max-lines respecté par rapport à ${ref}.\n`)
}
