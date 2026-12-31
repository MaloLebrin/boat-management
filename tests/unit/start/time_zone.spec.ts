import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const run = promisify(execFile)

/** Lance Node avec `TZ=UTC`, comme un serveur ou un `.env` copié de l'exemple. */
async function nodeInUtc(args: string[]): Promise<string> {
  const { stdout } = await run(process.execPath, args, {
    cwd: ROOT,
    // Les process enfants ne participent pas à la mesure de couverture.
    env: { ...process.env, TZ: 'UTC', NODE_V8_COVERAGE: '' },
  })
  return stdout
}

/**
 * L'application travaille à l'heure de Paris quelle que soit la variable `TZ`
 * du serveur (#1356).
 */
test.group('Fuseau du process', () => {
  test('juste après minuit à Paris, Date, Intl et Luxon rendent le jour de Paris', async ({
    assert,
  }) => {
    const output = await nodeInUtc([
      '--import=@poppinss/ts-exec',
      'tests/fixtures/time_zone_probe.ts',
    ])
    const { before, after, dotEnvLoaded, afterDotEnv } = JSON.parse(output)

    // Témoin : sans le module, les mêmes instants tombent la veille.
    assert.equal(before.summer.luxon, '2026-07-14 22:30')
    assert.equal(before.winter.luxon, '2026-01-14 23:30')

    const paris = {
      summer: { luxon: '2026-07-15 00:30', date: '15 0:30', intl: '15/07/2026 00:30' },
      winter: { luxon: '2026-01-15 00:30', date: '15 0:30', intl: '15/01/2026 00:30' },
    }
    assert.deepEqual(after, paris)

    // Un `TZ=UTC` écrit dans `.env` ne reprend pas la main.
    assert.equal(dotEnvLoaded, 'loaded')
    assert.deepEqual(afterDotEnv, paris)
  }).timeout(20_000)

  test('une commande ace lancée avec TZ=UTC tourne à l’heure de Paris', async ({ assert }) => {
    // `--import` s'exécute avant `ace.js` : il ne fait qu'observer, à la sortie.
    const spy = `process.on('exit', () => console.log('zone=' + new Intl.DateTimeFormat().resolvedOptions().timeZone))`
    const output = await nodeInUtc([
      `--import=data:text/javascript,${encodeURIComponent(spy)}`,
      'ace.js',
      'list',
    ])
    assert.include(output, 'zone=Europe/Paris')
  }).timeout(20_000)

  test('le process de test lui-même tourne à l’heure de Paris', ({ assert }) => {
    assert.equal(DateTime.local().zoneName, 'Europe/Paris')
  })

  test('{$self} impose le fuseau avant tout autre import')
    .with(['bin/server.ts', 'bin/console.ts', 'bin/test.ts'])
    .run(({ assert }, entrypoint) => {
      const source = readFileSync(`${ROOT}${entrypoint}`, 'utf8')
      const imports = [
        ...source.matchAll(/^(?:import|await import|const .* = await import)\b.*$/gm),
      ]
      assert.include(imports[0][0], '#start/time_zone')
    })
})
