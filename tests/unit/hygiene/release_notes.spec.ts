import { test } from '@japa/runner'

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
const { classifyCommit, changelogTitle, buildReleaseNotes } = (await import(generatorUrl)) as {
  classifyCommit: (subject: string) => { section: string; line: string }
  changelogTitle: (markdown: string) => string | null
  buildReleaseNotes: (input: {
    commits: string[]
    changelogs: ChangelogEntry[]
    repoUrl: string
    previousTag: string | null
    nextTag: string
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
})
