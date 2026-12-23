import { test } from '@japa/runner'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * `scripts/deploy.sh` récupère les fichiers de la stack d'un dépôt privé.
 *
 * Le passage du dépôt en privé a cassé la mise en production : le script
 * téléchargeait sans authentification, et GitHub répond alors 404. Le vrai
 * script tourne ici avec de faux `curl`, `docker` et `flock` ; le faux `docker`
 * échoue toujours, ce qui l'arrête juste après les téléchargements.
 */

const SCRIPT = fileURLToPath(new URL('../../../scripts/deploy.sh', import.meta.url))
const SHA = 'a'.repeat(40)
const TOKEN = 'github_pat_Test123'

const CURL_STUB = `#!/usr/bin/env bash
echo "ARGS $*" >>"$CURL_LOG"
while [ "$#" -gt 0 ]; do
  case "$1" in
    -H) sed 's/^/HEADER /' "\${2#@}" >>"$CURL_LOG"; shift ;;
    -o) echo stub >"$2"; shift ;;
  esac
  shift
done
exit "\${CURL_EXIT:-0}"
`

function runDeploy(options: { token?: string; curlExit?: number } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-script-'))
  try {
    const bin = join(dir, 'bin')
    const stack = join(dir, 'stack')
    const log = join(dir, 'curl.log')
    mkdirSync(bin)
    mkdirSync(stack)
    writeFileSync(join(bin, 'curl'), CURL_STUB, { mode: 0o755 })
    writeFileSync(join(bin, 'docker'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    writeFileSync(join(bin, 'flock'), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
    writeFileSync(join(stack, '.env'), '')
    // Une surcharge locale : `override_args` vide ferait échouer bash 3.2 (macOS).
    writeFileSync(join(stack, 'docker-compose.vps.yml'), '')
    if (options.token !== undefined) writeFileSync(join(stack, '.github_token'), options.token)

    const result = spawnSync('bash', [SCRIPT, SHA], {
      encoding: 'utf8',
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        STACK_DIR: stack,
        CURL_LOG: log,
        CURL_EXIT: String(options.curlExit ?? 0),
      },
    })
    const lines = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []
    return {
      status: result.status,
      output: result.stdout + result.stderr,
      calls: lines.filter((line) => line.startsWith('ARGS ')),
      headers: lines.filter((line) => line.startsWith('HEADER ')),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test.group('Hygiene — deploy.sh downloads the stack files', () => {
  test('authenticates every download without exposing the token', ({ assert }) => {
    const { calls, headers, output } = runDeploy({ token: `${TOKEN}\n` })

    assert.lengthOf(calls, 4)
    for (const file of [
      'docker-compose.prod.yml',
      'Caddyfile',
      'docker/backup/hooks/10-verify-dump',
      'scripts/db_restore.sh',
    ]) {
      const url = `https://api.github.com/repos/MaloLebrin/boat-management/contents/${file}?ref=${SHA}`
      assert.isTrue(calls.some((call) => call.endsWith(` ${url}`)))
    }
    assert.lengthOf(
      headers.filter((header) => header === `HEADER Authorization: Bearer ${TOKEN}`),
      4
    )
    // Ni dans `ps`, ni dans les logs du job CI.
    assert.notInclude(calls.join('\n'), TOKEN)
    assert.notInclude(output, TOKEN)
    // Les téléchargements passés, le script s'arrête sur le faux `docker`.
    assert.include(output, 'docker-compose.prod.yml invalide au SHA')
  })

  test('downloads anonymously when there is no token file', ({ assert }) => {
    const { calls, headers } = runDeploy()

    assert.lengthOf(calls, 4)
    assert.include(headers, 'HEADER Accept: application/vnd.github.raw+json')
    assert.isFalse(headers.some((header) => header.includes('Authorization')))
  })

  for (const token of ['', 'abc"def']) {
    test(`refuses an unusable token file (${JSON.stringify(token)})`, ({ assert }) => {
      const { status, calls, output } = runDeploy({ token })

      assert.equal(status, 1)
      assert.lengthOf(calls, 0)
      assert.include(output, '.github_token vide ou invalide')
    })
  }

  test('stops at the first failed download and points to the token', ({ assert }) => {
    const { status, calls, output } = runDeploy({ token: TOKEN, curlExit: 22 })

    assert.equal(status, 1)
    assert.lengthOf(calls, 1)
    assert.include(output, 'téléchargement de docker-compose.prod.yml impossible')
    assert.include(output, '.github_token')
  })
})
