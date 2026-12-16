import { test } from '@japa/runner'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Le compose de production démarre sur une machine neuve (#1110).
 *
 * Le premier déploiement réel a cassé trois fois, sur des points qu'aucun test
 * ne voyait : le volume Postgres 18 monté sur l'ancien chemin, un `--force`
 * passé à `db:seed` (qui ne le connaît pas) et un paquet du rendu SSR rangé en
 * devDependencies, absent d'une image installée en `pnpm install --prod`.
 * Comme les autres gardes d'hygiène, celle-ci relit le disque.
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

interface PackageJson {
  scripts: Record<string, string>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
}
const pkg = JSON.parse(read('package.json')) as PackageJson

/** La commande `sh -c` du service `migrator`. */
function migratorCommand(): string {
  const compose = read('docker-compose.prod.yml')
  const match = /migrator:[\s\S]*?- -c\n\s+- (.+)\n/.exec(compose)
  if (!match) throw new Error('commande du migrator introuvable')
  return match[1]
}

/** Chaque appel `node ace …` d'une chaîne `a && b && c`. */
const aceCalls = (command: string) =>
  command
    .split('&&')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('node ace '))

const seededFiles = (command: string) =>
  aceCalls(command)
    .filter((call) => call.startsWith('node ace db:seed'))
    .map((call) => /--files=(\S+)/.exec(call)?.[1])

/** Code chargé par le serveur, les workers ou le bundle SSR de l'image. */
const RUNTIME_DIRS = [
  'app',
  'bin',
  'commands',
  'config',
  'database',
  'inertia',
  'providers',
  'shared',
  'start',
]
const NOT_RUNTIME = [
  /^bin\/test\.ts$/,
  // Service worker : compilé en fichier statique au build, jamais importé par Node.
  /^inertia\/sw\.ts$/,
  /\.(spec|test)\.ts$/,
  /\.d\.ts$/,
]

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(join(ROOT, path)).isDirectory()) return sourceFiles(path)
    return /\.(ts|vue|js)$/.test(name) ? [path] : []
  })
}

/** Paquets importés (hors `import type`, effacé à la compilation) → fichiers. */
function runtimePackages(): Map<string, string[]> {
  const builtins = new Set(builtinModules)
  const packages = new Map<string, string[]>()
  const files = RUNTIME_DIRS.flatMap(sourceFiles).filter(
    (file) => !NOT_RUNTIME.some((pattern) => pattern.test(file))
  )
  for (const file of files) {
    const source = read(file)
    const specifiers = [
      ...source.matchAll(/^\s*import\s+(?!type\s)(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm),
      ...source.matchAll(/^\s*export\s+(?!type\s)[^'"]*?\sfrom\s+['"]([^'"]+)['"]/gm),
      ...source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g),
    ].map((match) => match[1])
    for (const specifier of specifiers) {
      if (/^(\.|#|~|node:|virtual:|@generated\/)/.test(specifier)) continue
      const name = specifier.startsWith('@')
        ? specifier.split('/').slice(0, 2).join('/')
        : specifier.split('/')[0]
      if (builtins.has(name)) continue
      packages.set(name, [...(packages.get(name) ?? []), file])
    }
  }
  return packages
}

test.group('Hygiene — the production stack starts on a fresh machine', () => {
  test('Postgres 18 data volume is mounted on /var/lib/postgresql', ({ assert }) => {
    // Depuis la 18, l'image range ses données dans /var/lib/postgresql/<majeure>/docker
    // et refuse de démarrer si un volume occupe l'ancien /var/lib/postgresql/data.
    const compose = read('docker-compose.prod.yml')
    assert.match(compose, /image: postgres:18/)
    assert.match(compose, /- pg_data:\/var\/lib\/postgresql\n/)
    assert.notMatch(compose, /^\s*- \w+:\/var\/lib\/postgresql\/data/m)
  })

  for (const [label, command] of [
    ['migrator service', migratorCommand()],
    ['migrate:prod script', pkg.scripts['migrate:prod']],
  ] as const) {
    test(`${label}: --force on migration:run only`, ({ assert }) => {
      const calls = aceCalls(command)
      assert.isAtLeast(calls.length, 2)
      // Adonis refuse de migrer sans --force quand NODE_ENV=production…
      assert.equal(calls[0], 'node ace migration:run --force')
      // … et db:seed s'arrête sur « Unknown flag "--force" ».
      for (const call of calls.slice(1)) {
        assert.match(call, /^node ace db:seed --files=database\/seeders\/\w+\.js$/)
      }
    })
  }

  test('the migrator and migrate:prod seed the same catalogs', ({ assert }) => {
    assert.deepEqual(seededFiles(migratorCommand()), seededFiles(pkg.scripts['migrate:prod']))
  })

  test('no runtime import resolves to a devDependency', ({ assert }) => {
    const packages = runtimePackages()
    // La découverte trouve bien quelque chose, dont le moteur SSR.
    assert.isTrue(packages.has('@adonisjs/core'))
    assert.isTrue(packages.has('@vue/server-renderer'))

    const offenders = [...packages]
      .filter(([name]) => name in pkg.devDependencies)
      .map(([name, files]) => `${name} (${[...new Set(files)].slice(0, 3).join(', ')})`)
    assert.deepEqual(
      offenders,
      [],
      `absents d'une image installée en --prod : ${offenders.join(' ; ')}`
    )
  })
})
