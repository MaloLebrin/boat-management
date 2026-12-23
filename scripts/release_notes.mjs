#!/usr/bin/env node
// Notes of a GitHub release, from the squashed commits of main and the
// changelog entries. Shared as is by several repositories, like release.mjs.
//
//   node scripts/release_notes.mjs <previous tag | ""> <new tag> [<revision>] [<repository URL>]
//
// Without the URL, it is worked out from `origin`, credentials removed.
//
// Pull requests carry no label: commits are sorted by their prefix
// `type(scope): title (#issue) (#PR)`, then the `docs/changelog/*.md` files
// added since the previous tag are linked.

import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

import config from './release_config.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** Without a previous tag, the whole history is not listed. */
export const FIRST_RELEASE_COMMIT_LIMIT = 20

const TECHNICAL_TYPES = new Set(['build', 'chore', 'ci', 'docs', 'refactor', 'style', 'test'])
const TECHNICAL_SCOPES = new Set(['ci', 'deploy', 'deps', 'docker', 'e2e', 'test', 'tests'])

const SECTIONS = ['feat', 'fix', 'technical', 'other']
const LABELS = {
  fr: {
    feat: '✨ Nouveautés',
    fix: '🐛 Correctifs',
    technical: '🔧 Technique',
    other: 'Autres',
    details: '📚 Détails',
    none: 'Aucun changement.',
    compare: '**Comparer** :',
  },
  en: {
    feat: '✨ New features',
    fix: '🐛 Fixes',
    technical: '🔧 Technical',
    other: 'Other',
    details: '📚 Details',
    none: 'No changes.',
    compare: '**Compare**:',
  },
}

const CONVENTIONAL = /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?!?\s*:\s*(?<title>.+)$/i
const DATE = String.raw`\d{4}-\d{2}-\d{2}`

/**
 * Section and line of a commit subject.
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
 * Title of a changelog entry, without its leading date. When the main title
 * is the date alone, the first subtitle is the title.
 * @param {string} markdown
 * @returns {string | null}
 */
export function changelogTitle(markdown) {
  const lines = markdown.split('\n')
  const heading = lines.find((line) => line.startsWith('# '))
  if (!heading) return null
  const title = heading.slice(2).trim()
  if (new RegExp(`^${DATE}$`).test(title)) {
    const subtitle = lines.find((line) => line.startsWith('## '))
    return subtitle ? subtitle.slice(3).trim() : title
  }
  return title.replace(new RegExp(`^${DATE}\\s*[—–:-]\\s*`), '').trim()
}

/**
 * A `[` or `]` in the text of a markdown link would break it.
 * @param {string} text
 * @returns {string}
 */
export function escapeLinkText(text) {
  return text.replace(/[[\]\\]/g, (char) => `\\${char}`)
}

/**
 * @param {{
 *   commits: string[],
 *   changelogs: { path: string, title: string }[],
 *   repoUrl: string,
 *   previousTag: string | null,
 *   nextTag: string,
 *   locale?: 'fr' | 'en',
 * }} input
 * @returns {string}
 */
export function buildReleaseNotes(input) {
  const { commits, changelogs, repoUrl, previousTag, nextTag, locale = config.locale } = input
  const labels = LABELS[locale]
  // `git log` lists the latest first: back to chronological order, like the entries.
  const classified = [...commits]
    .reverse()
    .filter((subject) => subject.trim())
    .map((subject) => classifyCommit(subject))

  const blocks = SECTIONS.map((key) => ({
    title: labels[key],
    lines: classified.filter(({ section }) => section === key).map(({ line }) => line),
  }))
    .filter(({ lines }) => lines.length > 0)
    .map(({ title, lines }) => `## ${title}\n\n${lines.join('\n')}`)
  if (blocks.length === 0) blocks.push(`_${labels.none}_`)

  if (changelogs.length > 0) {
    const links = changelogs.map(
      ({ path, title }) => `- [${escapeLinkText(title)}](${repoUrl}/blob/${nextTag}/${path})`
    )
    blocks.push(`## ${labels.details}\n\n${links.join('\n')}`)
  }

  if (previousTag) {
    const range = `${previousTag}...${nextTag}`
    blocks.push(`${labels.compare} [${range}](${repoUrl}/compare/${range})`)
  }

  return `${blocks.join('\n\n')}\n`
}

/**
 * @param {string[]} args
 * @param {string} [cwd]
 */
function git(args, cwd = ROOT) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}

/**
 * Commits and changelog entries of the repository.
 * @param {string | null} previousTag
 * @param {string} ref
 * @param {string} [cwd] repository to read (this one by default)
 */
export function collectFromGit(previousTag, ref, cwd = ROOT) {
  const range = previousTag
    ? [`${previousTag}..${ref}`]
    : ['-n', `${FIRST_RELEASE_COMMIT_LIMIT}`, ref]
  const commits = git(['log', '--no-merges', '--format=%s', ...range], cwd)
    .split('\n')
    .filter(Boolean)
  if (!previousTag) return { commits, changelogs: [] }

  const changelogs = git(
    ['diff', '--name-only', '--diff-filter=A', previousTag, ref, '--', 'docs/changelog'],
    cwd
  )
    .split('\n')
    .filter((path) => path.endsWith('.md') && !path.endsWith('README.md'))
    .sort()
    .map((path) => ({ path, title: changelogTitle(git(['show', `${ref}:${path}`], cwd)) ?? path }))
  return { commits, changelogs }
}

/**
 * Web address of a GitHub remote, without credentials: `git@github.com:o/r.git`,
 * `ssh://git@github.com/o/r.git` and `https://user:token@github.com/o/r.git`
 * all give `https://github.com/o/r`.
 * @param {string} remote
 * @returns {string}
 */
export function webUrlFromRemote(remote) {
  return remote
    .trim()
    .replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\//, 'https://$1/')
    .replace(/^(https?:\/\/)[^@/]+@/, '$1')
    .replace(/\.git$/, '')
    .replace(/\/$/, '')
}

// `process.argv[1]` is missing when a test imports the module.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [previousArg, nextTag, ref = 'HEAD', repoUrlArg] = process.argv.slice(2)
  if (previousArg === undefined || !nextTag) {
    process.stderr.write(
      'Usage: node scripts/release_notes.mjs <previous tag | ""> <new tag> [<revision>] [<repository URL>]\n'
    )
    process.exit(2)
  }
  const previousTag = previousArg || null
  const repoUrl = webUrlFromRemote(repoUrlArg || git(['remote', 'get-url', 'origin']))
  const { commits, changelogs } = collectFromGit(previousTag, ref)
  process.stdout.write(buildReleaseNotes({ commits, changelogs, repoUrl, previousTag, nextTag }))
}
