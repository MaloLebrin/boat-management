import { test } from '@japa/runner'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

/**
 * Notes de la Release GitHub produites par `pnpm release` (#1137).
 *
 * Les PR ne portent pas de labels : `scripts/release_notes.mjs` classe les
 * commits squashés d'après leur préfixe `type(scope) : titre`, puis lie les
 * fiches `docs/changelog/` ajoutées depuis le tag précédent.
 */

interface ChangelogEntry {
  path: string
  title: string
}

// Spécifieur non littéral : le module est un .mjs sans déclarations de types.
const generatorUrl = new URL('../../../scripts/release_notes.mjs', import.meta.url).href
const {
  classifyCommit,
  changelogTitle,
  escapeLinkText,
  webUrlFromRemote,
  collectFromGit,
  buildReleaseNotes,
} = (await import(generatorUrl)) as {
  classifyCommit: (subject: string) => { section: string; line: string }
  changelogTitle: (markdown: string) => string | null
  escapeLinkText: (text: string) => string
  webUrlFromRemote: (remote: string) => string
  collectFromGit: (
    previousTag: string | null,
    ref: string,
    cwd?: string
  ) => { commits: string[]; changelogs: ChangelogEntry[] }
  buildReleaseNotes: (input: {
    commits: string[]
    changelogs: ChangelogEntry[]
    repoUrl: string
    previousTag: string | null
    nextTag: string
    locale?: 'fr' | 'en'
  }) => string
}

const REPO = 'https://github.com/acme/app'

test.group('release notes — classement des commits', () => {
  test('feat et fix vont dans leur section, avec le scope en gras', ({ assert }) => {
    assert.deepEqual(classifyCommit('feat(admin) : journal des actions (#1127) (#1134)'), {
      section: 'feat',
      line: '- **admin** — journal des actions (#1127) (#1134)',
    })
    assert.deepEqual(classifyCommit('fix(auth): e-mails en minuscules (#1114)'), {
      section: 'fix',
      line: '- **auth** — e-mails en minuscules (#1114)',
    })
  })

  test('un type ou un scope technique va dans « Technique »', ({ assert }) => {
    for (const subject of [
      'chore : bump',
      'ci(lint) : shellcheck',
      'refactor(boats) : extraction',
      'fix(tests) : base en tmpfs',
      'fix(e2e) : audit axe',
      'fix(docker) : volume',
      'fix(deps) : réaligner vue',
      'feat(deploy) : mise en production par tag',
    ]) {
      assert.equal(classifyCommit(subject).section, 'technical', subject)
    }
  })

  test('un sujet hors convention va dans « Autres », tel quel', ({ assert }) => {
    assert.deepEqual(classifyCommit('Merge du correctif urgent'), {
      section: 'other',
      line: '- Merge du correctif urgent',
    })
    assert.equal(classifyCommit('perf(planning) : cache').section, 'other')
  })

  test('sans scope, la ligne ne porte que le titre', ({ assert }) => {
    assert.equal(classifyCommit('feat: nouvel écran').line, '- nouvel écran')
    assert.equal(classifyCommit('feat!: rupture').section, 'feat')
  })
})

test.group('release notes — titres des fiches changelog', () => {
  test('retire le # et la date de tête', ({ assert }) => {
    assert.equal(
      changelogTitle('# 2026-12-17 — Back-office : écran Organisations (#1123)\n\nCorps'),
      'Back-office : écran Organisations (#1123)'
    )
    assert.equal(changelogTitle('intro\n# Sans date\n'), 'Sans date')
  })

  test('sans titre de niveau 1, null', ({ assert }) => {
    assert.isNull(changelogTitle('## Sous-titre\ntexte'))
  })

  test('un titre réduit à la date laisse la place au premier sous-titre', ({ assert }) => {
    assert.equal(changelogTitle('# 2026-12-09\n\n## CI : minutes\n'), 'CI : minutes')
    assert.equal(changelogTitle('# 2026-12-09\ntexte'), '2026-12-09')
    assert.equal(changelogTitle('# 2026-12-23 : thèmes'), 'thèmes')
  })
})

test.group('release notes — document complet', () => {
  test('sections dans l’ordre, détails liés au tag, lien de comparaison', ({ assert }) => {
    const notes = buildReleaseNotes({
      commits: ['fix(ai) : quota BYOK (#1133)', 'ci : cache', 'feat(admin) : journal (#1134)', ''],
      changelogs: [{ path: 'docs/changelog/2026-12-18-1134-journal.md', title: 'Journal (#1127)' }],
      repoUrl: REPO,
      previousTag: 'v0.1.1',
      nextTag: 'v0.1.2',
    })

    const order = ['## ✨ Nouveautés', '## 🐛 Correctifs', '## 🔧 Technique', '## 📚 Détails']
    const positions = order.map((heading) => notes.indexOf(heading))
    assert.notInclude(positions, -1)
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions
    )
    assert.notInclude(notes, 'Autres')

    assert.include(notes, '- **admin** — journal (#1134)')
    assert.include(
      notes,
      `- [Journal (#1127)](${REPO}/blob/v0.1.2/docs/changelog/2026-12-18-1134-journal.md)`
    )
    assert.include(notes, `[v0.1.1...v0.1.2](${REPO}/compare/v0.1.1...v0.1.2)`)
    assert.isTrue(notes.endsWith('\n'))
  })

  test('les commits sont listés dans l’ordre chronologique', ({ assert }) => {
    // `git log` donne le plus récent en premier.
    const notes = buildReleaseNotes({
      commits: ['feat : troisième', 'feat : deuxième', 'feat : premier'],
      changelogs: [],
      repoUrl: REPO,
      previousTag: 'v1.0.0',
      nextTag: 'v1.1.0',
    })
    assert.include(notes, '- premier\n- deuxième\n- troisième')
  })

  test('un crochet dans le titre d’une fiche ne casse pas le lien', ({ assert }) => {
    assert.equal(escapeLinkText('Écran [beta] \\ test'), 'Écran \\[beta\\] \\\\ test')
    const notes = buildReleaseNotes({
      commits: ['feat : x'],
      changelogs: [{ path: 'docs/changelog/a.md', title: 'Écran [beta]' }],
      repoUrl: REPO,
      previousTag: 'v1.0.0',
      nextTag: 'v1.1.0',
    })
    assert.include(notes, `- [Écran \\[beta\\]](${REPO}/blob/v1.1.0/docs/changelog/a.md)`)
  })

  test('première version : ni détails ni comparaison', ({ assert }) => {
    const notes = buildReleaseNotes({
      commits: ['feat : premier écran'],
      changelogs: [],
      repoUrl: REPO,
      previousTag: null,
      nextTag: 'v0.0.1',
    })
    assert.notInclude(notes, 'Détails')
    assert.notInclude(notes, 'Comparer')
  })

  test('aucun commit : le document le dit', ({ assert }) => {
    const notes = buildReleaseNotes({
      commits: [],
      changelogs: [],
      repoUrl: REPO,
      previousTag: 'v1.0.0',
      nextTag: 'v1.0.1',
    })
    assert.include(notes, '_Aucun changement._')
  })

  test('notes en anglais', ({ assert }) => {
    const notes = buildReleaseNotes({
      commits: ['fix: typo', 'feat(web): themes'],
      changelogs: [{ path: 'docs/changelog/a.md', title: 'A' }],
      repoUrl: REPO,
      previousTag: 'v1.0.0',
      nextTag: 'v1.1.0',
      locale: 'en',
    })
    for (const text of ['## ✨ New features', '## 🐛 Fixes', '## 📚 Details', '**Compare**: [']) {
      assert.include(notes, text)
    }
  })
})

test.group('release notes — URL du dépôt', () => {
  test('toutes les formes de remote donnent l’URL web, sans identifiants', ({ assert }) => {
    for (const remote of [
      'git@github.com:acme/app.git',
      'ssh://git@github.com/acme/app.git',
      'ssh://git@github.com:22/acme/app.git',
      'https://github.com/acme/app.git',
      'https://user:ghp_secret@github.com/acme/app.git',
      'https://x-access-token@github.com/acme/app/\n',
    ]) {
      assert.equal(webUrlFromRemote(remote), REPO, remote)
    }
  })
})

test.group('release notes — lecture du dépôt git', (group) => {
  let repo = ''
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'tag.gpgsign=false',
        ...args,
      ],
      { cwd: repo, encoding: 'utf8' }
    )
  const commit = (subject: string, files: Record<string, string> = {}) => {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, path)), { recursive: true })
      writeFileSync(join(repo, path), content)
    }
    git('add', '-A')
    git('commit', '--allow-empty', '-q', '--no-verify', '-m', subject)
  }

  group.each.setup(() => {
    repo = mkdtempSync(join(tmpdir(), 'release-notes-'))
    git('init', '-q', '-b', 'main')
    commit('feat : socle', {
      'docs/changelog/README.md': '# Changelog\n',
      'docs/changelog/2026-01-01-0900-socle.md': '# 2026-01-01 — Socle (#1)\n',
    })
    git('tag', '-a', 'v0.1.0', '-m', 'v0.1.0')
    return () => rmSync(repo, { recursive: true, force: true })
  })

  test('commits et fiches ajoutées depuis le tag, README et fiches modifiées exclus', ({
    assert,
  }) => {
    commit('fix(auth) : e-mails (#2) (#3)', {
      'docs/changelog/2026-01-02-1000-emails.md': '# 2026-01-02 — E-mails en minuscules (#2)\n',
      'docs/changelog/2026-01-01-0900-socle.md': '# 2026-01-01 — Socle (#1)\n\nComplément\n',
      'docs/changelog/README.md': '# Changelog\n\nMis à jour\n',
      'docs/changelog/notes.txt': 'pas une fiche\n',
    })
    commit('feat(boats) : liste (#4) (#5)', {
      'docs/changelog/2026-01-03-1100-liste.md': 'Sans titre de niveau 1\n',
    })

    const { commits, changelogs } = collectFromGit('v0.1.0', 'HEAD', repo)

    assert.deepEqual(commits, ['feat(boats) : liste (#4) (#5)', 'fix(auth) : e-mails (#2) (#3)'])
    assert.deepEqual(changelogs, [
      { path: 'docs/changelog/2026-01-02-1000-emails.md', title: 'E-mails en minuscules (#2)' },
      // Sans `# titre`, le chemin sert de libellé.
      {
        path: 'docs/changelog/2026-01-03-1100-liste.md',
        title: 'docs/changelog/2026-01-03-1100-liste.md',
      },
    ])
  })

  test('la révision borne la lecture : un commit postérieur n’apparaît pas', ({ assert }) => {
    commit('fix : inclus', {
      'docs/changelog/2026-01-02-1000-inclus.md': '# 2026-01-02 — Inclus\n',
    })
    const taggedSha = git('rev-parse', 'HEAD').trim()
    commit('feat : après le tag', {
      'docs/changelog/2026-01-03-1000-apres.md': '# 2026-01-03 — Après\n',
    })

    const { commits, changelogs } = collectFromGit('v0.1.0', taggedSha, repo)
    assert.deepEqual(commits, ['fix : inclus'])
    assert.deepEqual(
      changelogs.map(({ title }) => title),
      ['Inclus']
    )
  })

  test('sans tag précédent : derniers commits, aucune fiche', ({ assert }) => {
    commit('fix : deuxième')
    const { commits, changelogs } = collectFromGit(null, 'HEAD', repo)
    assert.deepEqual(commits, ['fix : deuxième', 'feat : socle'])
    assert.deepEqual(changelogs, [])
  })
})
