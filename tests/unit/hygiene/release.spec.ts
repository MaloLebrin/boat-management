import { test } from '@japa/runner'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * `pnpm release` : calcul de la version, puis releases complètes dans des
 * dépôts git jetables (remote nu `origin`), `gh` remplacé.
 */

interface ReleaseCheck {
  skipFlag: string
  run: (context: { show: (path: string) => string }) => string | null
}

interface ReleaseConfig {
  locale: 'fr' | 'en'
  effect: string
  workflow: string | null
  publishRelease: boolean
  checks?: ReleaseCheck[]
}

interface ReleaseDependencies {
  cwd: string
  config: ReleaseConfig
  log: (line: string) => void
  ask: (question: string) => Promise<boolean>
  gh: (args: string[]) => string
}

// Spécifieurs non littéraux : les modules sont des .mjs sans déclarations de types.
const scriptUrl = (name: string) => new URL(`../../../scripts/${name}`, import.meta.url).href
const { compareVersions, latestVersion, nextVersion, parseArguments, release } = (await import(
  scriptUrl('release.mjs')
)) as {
  compareVersions: (a: string, b: string) => number
  latestVersion: (tags: string[]) => string | null
  nextVersion: (requested: string | undefined, latest: string | null) => string
  parseArguments: (argv: string[], checks?: ReleaseCheck[]) => Record<string, unknown>
  release: (argv: string[], dependencies: ReleaseDependencies) => Promise<string | null>
}
const { default: projectConfig } = (await import(scriptUrl('release_config.mjs'))) as {
  default: ReleaseConfig
}

const URL_OF_REPO = 'https://github.com/acme/app'
const CHECK: ReleaseCheck = {
  skipFlag: '--skip-notice',
  run: ({ show }) => (show('notice.md').includes('TODO') ? 'Notice à compléter' : null),
}

test.group('release — version', () => {
  test('compare des nombres, pas du texte', ({ assert }) => {
    assert.isAbove(compareVersions('1.10.0', '1.9.0'), 0)
    assert.isBelow(compareVersions('1.2.3', '2.0.0'), 0)
    assert.equal(compareVersions('1.2.3', '1.2.3'), 0)
  })

  test('garde le plus haut tag vX.Y.Z et ignore les autres', ({ assert }) => {
    const tags = ['v1.9.0', 'v1.10.0', 'v2.0.0-rc.1', '3.0.0', 'v01.99.0', 'desktop-v4.0.0', '']
    assert.equal(latestVersion(tags), '1.10.0')
    assert.isNull(latestVersion(['', 'v1.0.0-rc.1']))
  })

  test('fix/patch, feat/minor et major incrémentent la dernière version', ({ assert }) => {
    assert.equal(nextVersion('fix', '1.2.4'), '1.2.5')
    assert.equal(nextVersion('patch', '1.2.4'), '1.2.5')
    assert.equal(nextVersion('feat', '1.2.4'), '1.3.0')
    assert.equal(nextVersion('minor', '1.2.4'), '1.3.0')
    assert.equal(nextVersion('major', '1.2.4'), '2.0.0')
    assert.equal(nextVersion('feat', null), '0.1.0')
  })

  test('accepte un numéro précis, avec ou sans v', ({ assert }) => {
    assert.equal(nextVersion('1.3.0', '1.2.4'), '1.3.0')
    assert.equal(nextVersion('v1.3.0', null), '1.3.0')
  })

  test('refuse un numéro absent, mal formé ou pas plus haut', ({ assert }) => {
    for (const requested of [undefined, '', '1.3', 'next', 'constructor', '1.3.0-rc.1']) {
      assert.throws(() => nextVersion(requested, '1.2.4'), /Give fix, feat, major/)
    }
    assert.throws(() => nextVersion('1.2.4', '1.2.4'), /must be higher/)
    assert.throws(() => nextVersion('1.1.9', '1.2.4'), /must be higher/)
  })
})

test.group('release — arguments', () => {
  test('lit la version et les options', ({ assert }) => {
    const argv = ['feat', '--commit', 'abc123', '--dry-run', '-y', '--skip-notice']
    assert.deepEqual(parseArguments(argv, [CHECK]), {
      requested: 'feat',
      commit: 'abc123',
      yes: true,
      dryRun: true,
      skipped: ['--skip-notice'],
    })
  })

  test('refuse une option inconnue, une seconde version, un --commit sans valeur', ({ assert }) => {
    assert.throws(() => parseArguments(['fix', '--force']), /Unknown option/)
    assert.throws(() => parseArguments(['fix', '--skip-notice']), /Unknown option/)
    assert.throws(() => parseArguments(['fix', 'feat']), /Unexpected argument/)
    assert.throws(() => parseArguments(['fix', '--commit']), /needs a commit/)
    assert.throws(() => parseArguments(['fix', '--commit', '--yes']), /needs a commit/)
  })
})

test.group('release — réglages du dépôt', () => {
  test('le workflow à suivre existe et écoute les tags', ({ assert }) => {
    assert.include(['fr', 'en'], projectConfig.locale)
    if (projectConfig.workflow === null) return
    const workflow = readFileSync(
      new URL(`../../../.github/workflows/${projectConfig.workflow}`, import.meta.url),
      'utf8'
    )
    assert.match(workflow, /^ {4}tags:/m)
  })
})

test.group('release — dépôt jetable', (group) => {
  // Chaque test lance une vingtaine de commandes git : plus long que les 2 s de la suite.
  group.each.timeout(20_000)

  let root = ''
  let work = ''
  let logs: string[] = []
  let ghCalls: string[][] = []

  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: 'pipe' }).trim()
  const commit = (subject: string) =>
    git('commit', '--quiet', '--allow-empty', '--no-verify', '-m', subject)
  const push = () => git('push', '--quiet', 'origin', 'main')
  const remoteTags = () =>
    git('ls-remote', '--tags', '--refs', 'origin')
      .split('\n')
      .filter(Boolean)
      .map((line) => line.replace(/^.*refs\/tags\//, ''))
  const shaOf = (ref: string) => git('rev-parse', `${ref}^{commit}`)

  const start = (argv: string[], overrides: Partial<ReleaseDependencies> = {}) =>
    release(argv, {
      cwd: work,
      config: { locale: 'fr', effect: 'Effet.', workflow: 'deploy.yml', publishRelease: true },
      log: (line) => logs.push(line),
      ask: async () => {
        throw new Error('confirmation inattendue')
      },
      gh: (args) => {
        ghCalls.push(args)
        return args[0] === 'repo' ? URL_OF_REPO : ''
      },
      ...overrides,
    })

  group.each.setup(() => {
    logs = []
    ghCalls = []
    root = mkdtempSync(join(tmpdir(), 'release-'))
    work = join(root, 'work')
    execFileSync('git', ['init', '--quiet', '--bare', join(root, 'origin.git')])
    execFileSync('git', ['init', '--quiet', '--initial-branch=main', work])
    git('config', 'user.name', 'Test')
    git('config', 'user.email', 'test@example.com')
    git('config', 'commit.gpgsign', 'false')
    git('config', 'tag.gpgsign', 'false')
    git('config', 'core.hooksPath', '/dev/null')
    git('remote', 'add', 'origin', join(root, 'origin.git'))
    commit('feat : socle')
    push()
    return () => rmSync(root, { recursive: true, force: true })
  })

  test('première version : tag annoté sur origin/main, puis Release avec les notes', async ({
    assert,
  }) => {
    let notes = ''
    const tag = await start(['feat', '--yes'], {
      gh: (args) => {
        ghCalls.push(args)
        if (args[0] === 'repo') return URL_OF_REPO
        notes = readFileSync(args.at(-1)!, 'utf8')
        return ''
      },
    })

    assert.equal(tag, 'v0.1.0')
    assert.deepEqual(remoteTags(), ['v0.1.0'])
    assert.equal(git('cat-file', '-t', 'v0.1.0'), 'tag')
    assert.equal(shaOf('v0.1.0'), shaOf('origin/main'))
    assert.deepEqual(ghCalls[1].slice(0, 3), ['release', 'create', 'v0.1.0'])
    assert.include(notes, '- socle')
    assert.isFalse(existsSync(ghCalls[1].at(-1)!))
    assert.include(logs.at(-1)!, `${URL_OF_REPO}/actions/workflows/deploy.yml`)
  })

  test('une autre branche, des commits non poussés : seul origin/main part', async ({ assert }) => {
    git('switch', '--quiet', '-c', 'travail')
    commit('feat : pas fusionné')

    await start(['fix', '--yes'])

    assert.equal(shaOf('v0.0.1'), shaOf('origin/main'))
    assert.include(logs.join('\n'), '1 commit(s) of this branch are not on origin/main')
    assert.notInclude(logs.join('\n'), 'pas fusionné')
  })

  test('--commit vise un autre commit de main, et refuse un commit hors de main', async ({
    assert,
  }) => {
    const first = shaOf('HEAD')
    commit('fix : suite')
    push()
    await start(['1.0.0', '--commit', first, '--yes'])
    assert.equal(shaOf('v1.0.0'), first)

    commit('feat : local')
    await assert.rejects(() => start(['fix', '--commit', 'HEAD', '--yes']), /not on origin\/main/)
    await assert.rejects(() => start(['fix', '--commit', 'absent', '--yes']), /Commit not found/)
    assert.deepEqual(remoteTags(), ['v1.0.0'])
  })

  test('la version suit les tags d’origin ; un tag local homonyme arrête tout', async ({
    assert,
  }) => {
    await start(['1.2.3', '--yes'])
    commit('fix : suite')
    push()
    git('tag', 'v9.0.0')
    git('push', '--quiet', 'origin', 'HEAD:refs/tags/v2.0.0-rc.1')

    assert.equal(await start(['fix', '--yes']), 'v1.2.4')

    commit('fix : encore')
    push()
    await assert.rejects(() => start(['9.0.0', '--yes']), /exists in this clone but not on origin/)
  })

  test('aucun commit depuis la dernière version : refus', async ({ assert }) => {
    await start(['fix', '--yes'])
    await assert.rejects(() => start(['fix', '--yes']), /No commit since v0\.0\.1/)
  })

  test('--dry-run et une réponse négative ne créent rien', async ({ assert }) => {
    assert.isNull(await start(['fix', '--dry-run']))
    assert.isNull(await start(['fix'], { ask: async () => false }))
    assert.deepEqual(remoteTags(), [])
    assert.equal(git('tag', '--list'), '')
    assert.isTrue(ghCalls.every(([command]) => command === 'repo'))
  })

  test('push refusé : le tag local est retiré, rien n’est publié', async ({ assert }) => {
    git('config', 'remote.origin.pushurl', join(root, 'absent.git'))
    await assert.rejects(() => start(['fix', '--yes']), /git push .* failed/)
    assert.equal(git('tag', '--list'), '')
    assert.lengthOf(ghCalls, 1)
  })

  test('gh indisponible : arrêt avant de pousser le tag', async ({ assert }) => {
    const gh = () => {
      throw new Error('gh non connecté')
    }
    await assert.rejects(() => start(['fix', '--yes'], { gh }), /gh non connecté/)
    assert.deepEqual(remoteTags(), [])
  })

  test('Release en échec : le tag reste, la commande de reprise est donnée', async ({ assert }) => {
    const gh = (args: string[]) => {
      if (args[0] === 'repo') return URL_OF_REPO
      throw new Error('panne')
    }
    let message = ''
    await start(['fix', '--yes'], { gh }).catch((error: Error) => (message = error.message))

    assert.deepEqual(remoteTags(), ['v0.0.1'])
    const file = /gh release create v0\.0\.1 .*--notes-file (\S+)/.exec(message)![1]
    assert.include(readFileSync(file, 'utf8'), '- socle')
    rmSync(join(file, '..'), { recursive: true })
  })

  test('Release publiée par un workflow : gh n’est jamais appelé', async ({ assert }) => {
    await start(['fix', '--yes'], {
      config: { locale: 'en', effect: 'Effect.', workflow: null, publishRelease: false },
    })
    assert.deepEqual(remoteTags(), ['v0.0.1'])
    assert.lengthOf(ghCalls, 0)
  })

  test('un contrôle du dépôt bloque la release, son option le lève', async ({ assert }) => {
    execFileSync('sh', ['-c', 'echo TODO > notice.md'], { cwd: work })
    git('add', 'notice.md')
    commit('docs : notice')
    push()
    const config = {
      locale: 'fr' as const,
      effect: 'Effet.',
      workflow: null,
      publishRelease: false,
      checks: [CHECK],
    }

    await assert.rejects(() => start(['fix', '--yes'], { config }), /Notice à compléter/)
    assert.deepEqual(remoteTags(), [])
    assert.equal(await start(['fix', '--yes', '--skip-notice'], { config }), 'v0.0.1')
  })
})
