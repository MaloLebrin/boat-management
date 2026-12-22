import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Cliquet sur les `catch` des controllers (#1061).
 *
 * Une erreur métier étend `DomainError` et se traduit une seule fois, dans
 * `app/exceptions/handler.ts` : un controller n'a plus à la rattraper pour
 * flasher et rediriger. Tant que tous les domaines ne sont pas migrés, ce
 * compteur empêche le stock de `try/catch` de regonfler.
 *
 * ⚠️ Le plafond ne monte jamais. Un nouveau `catch` de traduction (flash +
 * redirection) se remplace par une `DomainError` ; un `catch` légitime (reprise
 * d'un traitement, appel externe toléré) se compense en migrant un autre bloc.
 * Quand une migration fait baisser le compte, abaisser `MAX_CATCHES` dans la
 * même PR. Le test n'exige pas l'égalité : deux PR ouvertes en parallèle qui
 * retirent chacune des `catch` casseraient `main` au second merge.
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const CONTROLLERS_DIR = join(ROOT, 'app/controllers')

/**
 * Plafond relevé après la migration du domaine `invoices`, abaissé par la
 * suppression de l'ajout direct de membre (#1186).
 */
const MAX_CATCHES = 270

/** `catch (error) {`, `catch {` et `.catch(` — pas le mot dans un commentaire. */
const CATCH = /\bcatch\s*[({]/g

function controllerFiles(dir: string = CONTROLLERS_DIR): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return controllerFiles(path)
      return entry.name.endsWith('.ts') ? [path] : []
    })
    .sort()
}

function catchCountOf(file: string): number {
  return readFileSync(file, 'utf8').match(CATCH)?.length ?? 0
}

function totalCatches(): number {
  return controllerFiles().reduce((total, file) => total + catchCountOf(file), 0)
}

test.group('Hygiene — les catch des controllers ne remontent pas (#1061)', () => {
  test('la découverte des controllers ne renvoie pas un ensemble vide', ({ assert }) => {
    // Sinon le cliquet passerait au vert sur zéro fichier.
    assert.isAbove(controllerFiles().length, 50, 'presque aucun controller découvert')
  })

  test('le nombre de catch ne dépasse pas le plafond', ({ assert }) => {
    const total = totalCatches()
    const worst = controllerFiles()
      .map((file) => ({ file: file.slice(ROOT.length), count: catchCountOf(file) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map(({ file, count }) => `${file} (${count})`)

    assert.isAtMost(
      total,
      MAX_CATCHES,
      `${total} catch dans app/controllers, plafond ${MAX_CATCHES}. Lever une DomainError ` +
        `(app/exceptions/domain_error.ts) au lieu de rattraper l'erreur dans le controller. ` +
        `Plus gros porteurs : ${worst.join(', ')}`
    )
  })

  test('un domaine déjà migré ne reprend pas de catch', ({ assert }) => {
    const migrated = ['invoices_controller.ts']
    for (const name of migrated) {
      assert.equal(
        catchCountOf(join(CONTROLLERS_DIR, name)),
        0,
        `${name} est migré vers DomainError : pas de catch`
      )
    }
  })
})
