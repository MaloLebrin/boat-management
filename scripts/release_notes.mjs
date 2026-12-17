#!/usr/bin/env node
// Notes de la Release GitHub créée par `pnpm release` (#1137).
//
//   node scripts/release_notes.mjs <tag précédent | ""> <nouveau tag> [<révision>]
//
// Les PR ne portent pas de labels : on classe les commits squashés de `main`
// d'après leur préfixe `type(scope) : titre (#issue) (#PR)`, puis on lie les
// fiches `docs/changelog/*.md` ajoutées depuis le tag précédent.

import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** Sans tag précédent, on ne remonte pas toute l'histoire. */
export const FIRST_RELEASE_COMMIT_LIMIT = 20

const TECHNICAL_TYPES = new Set(['build', 'chore', 'ci', 'docs', 'refactor', 'style', 'test'])
const TECHNICAL_SCOPES = new Set(['ci', 'deploy', 'deps', 'docker', 'e2e', 'test', 'tests'])

export const SECTIONS = [
  { key: 'feat', title: '✨ Nouveautés' },
  { key: 'fix', title: '🐛 Correctifs' },
  { key: 'technical', title: '🔧 Technique' },
  { key: 'other', title: 'Autres' },
]

const CONVENTIONAL = /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?!?\s*:\s*(?<title>.+)$/i

/**
 * Range un sujet de commit dans une section et le met en forme.
 * @param {string} subject
 * @returns {{ section: string, line: string }}
 */
export function classifyCommit(subject) {
  const match = CONVENTIONAL.exec(subject.trim())
  if (!match?.groups) return { section: 'other', line: `- ${subject.trim()}` }

  const type = match.groups.type.toLowerCase()
  const scope = match.groups.scope?.trim().toLowerCase()
  const title = match.groups.title.trim()
  const line = scope ? `- **${scope}** — ${title}` : `- ${title}`

  if (TECHNICAL_TYPES.has(type) || (scope && TECHNICAL_SCOPES.has(scope))) {
    return { section: 'technical', line }
  }
  if (type === 'feat' || type === 'fix') return { section: type, line }
  return { section: 'other', line }
}

/**
 * Titre d'une fiche changelog, sans le `#` ni la date de tête.
 * @param {string} markdown
 * @returns {string | null}
 */
export function changelogTitle(markdown) {
  const heading = markdown.split('\n').find((line) => line.startsWith('# '))
  if (!heading) return null
  return heading
    .slice(2)
    .replace(/^\d{4}-\d{2}-\d{2}\s*[—–-]\s*/, '')
    .trim()
}

/**
 * @param {{
 *   commits: string[],
 *   changelogs: { path: string, title: string }[],
 *   repoUrl: string,
 *   previousTag: string | null,
 *   nextTag: string,
 * }} input
 * @returns {string}
 */
export function buildReleaseNotes({ commits, changelogs, repoUrl, previousTag, nextTag }) {
  /** @type {Record<string, string[]>} */
  const grouped = {}
  for (const subject of commits) {
    if (!subject.trim()) continue
    const { section, line } = classifyCommit(subject)
    ;(grouped[section] ??= []).push(line)
  }

  const blocks = []
  for (const { key, title } of SECTIONS) {
    const lines = grouped[key]
    if (lines?.length) blocks.push(`## ${title}\n\n${lines.join('\n')}`)
  }
  if (blocks.length === 0) blocks.push('_Aucun changement._')

  if (changelogs.length > 0) {
    const links = changelogs.map(
      ({ path, title }) => `- [${title}](${repoUrl}/blob/${nextTag}/${path})`
    )
    blocks.push(`## 📚 Détails\n\n${links.join('\n')}`)
  }

  if (previousTag) {
    blocks.push(
      `**Comparer** : [${previousTag}...${nextTag}](${repoUrl}/compare/${previousTag}...${nextTag})`
    )
  }

  return `${blocks.join('\n\n')}\n`
}

/** @param {string[]} args */
function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' })
}

/**
 * Lit les commits et fiches changelog dans le dépôt.
 * @param {string | null} previousTag
 * @param {string} ref
 */
export function collectFromGit(previousTag, ref) {
  const range = previousTag
    ? [`${previousTag}..${ref}`]
    : ['-n', `${FIRST_RELEASE_COMMIT_LIMIT}`, ref]
  const commits = git(['log', '--no-merges', '--format=%s', ...range])
    .split('\n')
    .filter(Boolean)

  const changelogs = []
  if (previousTag) {
    const added = git([
      'diff',
      '--name-only',
      '--diff-filter=A',
      previousTag,
      ref,
      '--',
      'docs/changelog',
    ])
      .split('\n')
      .filter((path) => path.endsWith('.md') && !path.endsWith('README.md'))
      .sort()
    for (const path of added) {
      const title = changelogTitle(git(['show', `${ref}:${path}`])) ?? path
      changelogs.push({ path, title })
    }
  }
  return { commits, changelogs }
}

function repoUrlFromOrigin() {
  return git(['remote', 'get-url', 'origin'])
    .trim()
    .replace(/^git@github\.com:/, 'https://github.com/')
    .replace(/\.git$/, '')
}

// `process.argv[1]` est absent quand le module est importé par un test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [previousArg, nextTag, ref = 'HEAD'] = process.argv.slice(2)
  if (previousArg === undefined || !nextTag) {
    process.stderr.write(
      'Usage : node scripts/release_notes.mjs <tag précédent | ""> <nouveau tag> [<révision>]\n'
    )
    process.exit(2)
  }
  const previousTag = previousArg || null
  const { commits, changelogs } = collectFromGit(previousTag, ref)
  process.stdout.write(
    buildReleaseNotes({ commits, changelogs, repoUrl: repoUrlFromOrigin(), previousTag, nextTag })
  )
}
