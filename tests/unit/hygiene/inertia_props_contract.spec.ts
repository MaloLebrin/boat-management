import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Contrat de props entre le serveur et les pages Inertia (#1062).
 *
 * Les props partagées sont typées une seule fois, par `useSharedProps()`
 * (`inertia/composables/use_shared_props.ts`), à partir du type que le
 * générateur d'AdonisJS infère d'`InertiaMiddleware.share()`. Un cast
 * `page.props as …` remet un type écrit à la main entre les deux : le jour où
 * le middleware renomme le champ, le cast compile toujours et l'écran reçoit
 * `undefined`. C'est cette classe de régression que le test ferme.
 *
 * Seconde garde : un type déclaré dans `inertia/types/` ne porte pas le nom
 * d'un type de `shared/types/`. Deux `MaintenanceEventRow` aux formes
 * différentes, c'est l'auto-import qui choisit lequel une page reçoit.
 * `inertia/types/` se réduit à des ré-exports : on y migre vers `shared/types`,
 * on n'y déclare pas de doublon.
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

/** Le seul endroit où les props d'une page sont confiées à un type. */
const SHARED_PROPS_MODULE = 'inertia/composables/use_shared_props.ts'

/**
 * `page.props as X`, `(page.props as Record<…>)`, `event.detail.page.props as …`
 * et `props as any` — pas `defineProps` ni une prop de composant nommée `props`
 * suivie d'autre chose qu'un cast.
 */
const PAGE_PROPS_CAST = /\bpage\.props\s+as\b|\bprops\s+as\s+(?:any|Record)\b/

function walk(dir: string, accept: (name: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : walk(path, accept)
      return accept(entry.name) ? [path] : []
    })
    .sort()
}

function frontendFiles(): string[] {
  return walk(join(ROOT, 'inertia'), (name) => /\.(ts|vue)$/.test(name))
}

/** Noms déclarés (`export type X`, `export interface X`) — pas les ré-exports. */
function declaredTypeNames(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  return [...source.matchAll(/^export\s+(?:type|interface)\s+([A-Z]\w*)/gm)].map(
    (match) => match[1]
  )
}

test.group('Hygiène — contrat de props Inertia (#1062)', () => {
  test('la découverte des fichiers front ne renvoie pas un ensemble vide', ({ assert }) => {
    // Sinon les deux gardes passeraient au vert sur zéro fichier.
    assert.isAbove(frontendFiles().length, 200)
    assert.isAbove(walk(join(ROOT, 'shared/types'), (name) => name.endsWith('.ts')).length, 50)
  })

  test('aucun cast des props de page hors de useSharedProps()', ({ assert }) => {
    const offenders = frontendFiles()
      .map((file) => relative(ROOT, file))
      .filter((file) => file !== SHARED_PROPS_MODULE)
      .flatMap((file) =>
        readFileSync(join(ROOT, file), 'utf8')
          .split('\n')
          .map((line, index) => ({ line, at: `${file}:${index + 1}` }))
          .filter(({ line }) => PAGE_PROPS_CAST.test(line))
          .map(({ at, line }) => `${at}  ${line.trim()}`)
      )

    assert.deepEqual(
      offenders,
      [],
      'cast de `page.props` : lire les props partagées via `useSharedProps()` (ou `sharedPropsOf(page)` ' +
        'dans un écouteur du routeur), et typer les props propres à une page avec `usePage<…>()` ' +
        'et un type de `shared/types`.'
    )
  })

  test("aucun type d'inertia/types ne porte le nom d'un type de shared/types", ({ assert }) => {
    const shared = new Map<string, string>()
    for (const file of walk(join(ROOT, 'shared/types'), (name) => name.endsWith('.ts'))) {
      for (const name of declaredTypeNames(file)) shared.set(name, relative(ROOT, file))
    }

    const collisions = walk(join(ROOT, 'inertia/types'), (name) => name.endsWith('.ts')).flatMap(
      (file) =>
        declaredTypeNames(file)
          .filter((name) => shared.has(name))
          .map((name) => `${name} : ${relative(ROOT, file)} ↔ ${shared.get(name)}`)
    )

    assert.deepEqual(collisions, [], 'renommer ou ré-exporter depuis shared/types')
  })

  test('la garde de collision détecte bien un doublon (témoin)', ({ assert }) => {
    // Témoin : si la regex de `declaredTypeNames` cessait de reconnaître une
    // déclaration, la garde ci-dessus passerait au vert sans rien vérifier.
    const names = declaredTypeNames(join(ROOT, 'shared/types/boat_show.ts'))
    assert.includeMembers(names, [
      'BoatShowDetail',
      'BoatMaintenanceEventRow',
      'BoatShowShellProps',
    ])
    assert.notInclude(declaredTypeNames(join(ROOT, 'inertia/types/boat_show.ts')), 'BoatShowDetail')
  })
})
