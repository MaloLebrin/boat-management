#!/usr/bin/env node
// Tags a commit of origin/main as `vX.Y.Z` and pushes the tag. Shared as is by
// several repositories: whatever is specific to this one (what the tag starts,
// who publishes the GitHub release, extra checks) lives in release_config.mjs.
//
//   pnpm release <fix|feat|major|X.Y.Z> [--commit <ref>] [--dry-run] [--yes]
//
//   fix, patch    1.2.3 -> 1.2.4
//   feat, minor   1.2.3 -> 1.3.0
//   major         1.2.3 -> 2.0.0
//   X.Y.Z         this version, higher than the latest one
//   --commit      commit of main to release (default: head of origin/main)
//   --dry-run     shows the version and the notes, creates nothing
//   --yes         does not ask for confirmation
//
// It runs from any branch: only commits already on origin/main are released.
// The version lives in the tag only, nothing is committed.

import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

import projectConfig from './release_config.mjs'
import { buildReleaseNotes, collectFromGit, webUrlFromRemote } from './release_notes.mjs'

export class ReleaseError extends Error {}

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const BUMPS = { fix: 'patch', patch: 'patch', feat: 'minor', minor: 'minor', major: 'major' }

/** `[1, 2, 3]` for `1.2.3`, null for anything else. */
export function parseVersion(text) {
  const match = VERSION.exec(text)
  return match ? match.slice(1).map(Number) : null
}

/** Negative, zero or positive, as `a` is lower than, equal to or higher than `b`. */
export function compareVersions(a, b) {
  const right = parseVersion(b)
  const differences = parseVersion(a).map((number, index) => number - right[index])
  return differences.find((difference) => difference !== 0) ?? 0
}

/** Highest version among `vX.Y.Z` tags; others (`v1.2.3-rc.1`) are ignored. Null without any. */
export function latestVersion(tags) {
  const versions = tags
    .map((tag) => tag.trim())
    .filter((tag) => tag.startsWith('v') && parseVersion(tag.slice(1)))
    .map((tag) => tag.slice(1))
  return versions.sort(compareVersions).at(-1) ?? null
}

/** Version to release: the one given, or the latest one bumped. */
export function nextVersion(requested, latest) {
  const wanted = (requested ?? '').trim().replace(/^v/, '')
  const [major, minor, patch] = parseVersion(latest ?? '0.0.0')
  const bumped = {
    major: `${major + 1}.0.0`,
    minor: `${major}.${minor + 1}.0`,
    patch: `${major}.${minor}.${patch + 1}`,
  }
  const version = Object.hasOwn(BUMPS, wanted) ? bumped[BUMPS[wanted]] : wanted
  if (!parseVersion(version)) {
    throw new ReleaseError(
      `Give fix, feat, major or a version like 1.2.0 (got "${requested ?? ''}").`
    )
  }
  if (latest && compareVersions(version, latest) <= 0) {
    throw new ReleaseError(`Version ${version} must be higher than the latest one, ${latest}.`)
  }
  return version
}

/** Options of the command line. `checks` are the ones of the configuration, each with its skip flag. */
export function parseArguments(argv, checks = []) {
  const options = {
    requested: undefined,
    commit: undefined,
    yes: false,
    dryRun: false,
    skipped: [],
  }
  const rest = [...argv]
  while (rest.length > 0) {
    const argument = rest.shift()
    if (argument === '--yes' || argument === '-y') options.yes = true
    else if (argument === '--dry-run') options.dryRun = true
    else if (argument === '--commit') {
      options.commit = rest.shift()
      if (!options.commit || options.commit.startsWith('-')) {
        throw new ReleaseError('--commit needs a commit.')
      }
    } else if (checks.some(({ skipFlag }) => skipFlag === argument)) options.skipped.push(argument)
    else if (argument.startsWith('-')) throw new ReleaseError(`Unknown option: ${argument}`)
    else if (options.requested === undefined) options.requested = argument
    else throw new ReleaseError(`Unexpected argument: ${argument}`)
  }
  return options
}

/** Runs a command and returns its trimmed output; throws, or returns null with `allowFailure`. */
function run(command, args, { cwd, allowFailure = false }) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' })
  if (result.status === 0) return result.stdout.trim()
  if (allowFailure) return null
  const reason = result.error?.message ?? result.stderr.trim()
  throw new ReleaseError(`${command} ${args.join(' ')} failed:\n${reason}`)
}

async function askOnTerminal(question) {
  if (!process.stdin.isTTY) {
    throw new ReleaseError('No terminal to confirm on: pass --yes, or --dry-run to look only.')
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return /^(y|yes|o|oui)$/i.test((await prompt.question(question)).trim())
  } finally {
    prompt.close()
  }
}

/**
 * The whole release. `cwd`, `config`, `log`, `ask` and `gh` are replaced by the tests.
 * @returns {Promise<string | null>} the tag pushed, null when nothing was
 */
export async function release(argv, dependencies = {}) {
  const {
    cwd = ROOT,
    config = projectConfig,
    log = console.log,
    ask = askOnTerminal,
  } = dependencies
  const gh = dependencies.gh ?? ((args) => run('gh', args, { cwd }))
  const git = (args, options = {}) => run('git', args, { cwd, ...options })
  const checks = config.checks ?? []
  const options = parseArguments(argv, checks)

  // Before anything else: a tag pushed without its release would have to be caught up.
  // GitHub gives the address, so that one renamed since the clone is right in the notes.
  const repoUrl = config.publishRelease
    ? gh(['repo', 'view', '--json', 'url', '--jq', '.url'])
    : webUrlFromRemote(git(['remote', 'get-url', 'origin']))

  git(['fetch', '--quiet', '--tags', 'origin', 'main'])
  const commit = git(
    ['rev-parse', '--verify', '--quiet', `${options.commit ?? 'origin/main'}^{commit}`],
    {
      allowFailure: true,
    }
  )
  if (!commit) throw new ReleaseError(`Commit not found: ${options.commit}.`)
  if (
    git(['merge-base', '--is-ancestor', commit, 'origin/main'], { allowFailure: true }) === null
  ) {
    throw new ReleaseError(`${options.commit} is not on origin/main.`)
  }

  // The tags of origin, not those of the clone: a local tag never pushed would skew the number.
  const remoteTags = git(['ls-remote', '--tags', '--refs', 'origin', 'refs/tags/v*'])
    .split('\n')
    .map((line) => line.replace(/^.*refs\/tags\//, ''))
  const latest = latestVersion(remoteTags)
  const previousTag = latest && `v${latest}`
  const tag = `v${nextVersion(options.requested, latest)}`
  if (git(['tag', '--list', tag])) {
    throw new ReleaseError(`Tag ${tag} exists in this clone but not on origin: git tag -d ${tag}`)
  }

  const { commits, changelogs } = collectFromGit(previousTag, commit, cwd)
  if (commits.length === 0)
    throw new ReleaseError(`No commit since ${previousTag}: nothing to release.`)

  const problems = checks
    .filter(({ skipFlag }) => !options.skipped.includes(skipFlag))
    .map(({ run: check, skipFlag }) => {
      const problem = check({ show: (path) => git(['show', `${commit}:${path}`]) })
      return problem && `${problem} (${skipFlag} skips this check)`
    })
    .filter(Boolean)
  if (problems.length > 0) throw new ReleaseError(problems.join('\n'))

  const unpushed = git(['rev-list', '--count', 'origin/main..HEAD'], { allowFailure: true })
  if (unpushed && unpushed !== '0') {
    log(`Note: ${unpushed} commit(s) of this branch are not on origin/main and are not released.`)
  }

  const notes = buildReleaseNotes({
    commits,
    changelogs,
    repoUrl,
    previousTag,
    nextTag: tag,
    locale: config.locale,
  })
  log(`\nRelease ${tag} (latest: ${previousTag ?? 'none'})`)
  log(`Commit:  ${git(['log', '-1', '--format=%h %s', commit])}\n`)
  log(`${notes.trimEnd().replace(/^/gm, '  | ')}\n`)
  log(config.effect)
  if (options.dryRun) {
    log('Dry run: nothing was created.')
    return null
  }
  if (!options.yes && !(await ask(`Push ${tag}? [y/N] `))) {
    log('Nothing done.')
    return null
  }

  git(['tag', '--annotate', tag, '--message', tag, commit])
  try {
    git(['push', '--quiet', 'origin', `refs/tags/${tag}`])
  } catch (error) {
    // Removed so that the next run takes the same number again.
    git(['tag', '--delete', tag], { allowFailure: true })
    throw error
  }
  log(`${tag} pushed.`)

  if (config.publishRelease) publish({ tag, notes, gh, log })
  if (config.workflow) log(`Follow the run: ${repoUrl}/actions/workflows/${config.workflow}`)
  return tag
}

/** The tag is already online: a failure here keeps the notes and says how to go on. */
function publish({ tag, notes, gh, log }) {
  const file = join(mkdtempSync(join(tmpdir(), 'release-')), 'notes.md')
  writeFileSync(file, notes)
  const args = ['release', 'create', tag, '--verify-tag', '--title', tag, '--notes-file', file]
  try {
    gh(args)
  } catch (error) {
    throw new ReleaseError(
      `${error.message}\n${tag} is pushed, but its GitHub release is missing. To create it:\n  gh ${args.join(' ')}`
    )
  }
  rmSync(dirname(file), { recursive: true })
  log(`GitHub release ${tag} created.`)
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  release(process.argv.slice(2)).catch((error) => {
    if (!(error instanceof ReleaseError)) throw error
    console.error(`\nRelease stopped: ${error.message}`)
    process.exitCode = 1
  })
}
