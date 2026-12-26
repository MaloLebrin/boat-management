import { test } from '@japa/runner'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PAGES, PAGES_WITHOUT_DIRECT_VISIT } from '#tests/browser/pages_registry'

/**
 * Toute page Inertia est ouverte par la suite navigateur (#1268).
 *
 * Les smokes d'avant suivaient des listes écrites à la main : une page ajoutée
 * n'était ouverte nulle part, sans que rien n'échoue.
 */

const PAGES_DIR = fileURLToPath(new URL('../../../inertia/pages/', import.meta.url))

function pagesOnDisk(): string[] {
  return readdirSync(PAGES_DIR, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.vue'))
    .map((file) => file.replaceAll('\\', '/').replace(/\.vue$/, ''))
    .sort()
}

test.group('E2E pages hygiene (unit)', () => {
  const onDisk = pagesOnDisk()
  const visited = new Set(PAGES.map((entry) => entry.page))
  const excluded = Object.keys(PAGES_WITHOUT_DIRECT_VISIT)

  test('the scan sees the pages this guard assumes', ({ assert }) => {
    assert.isAbove(onDisk.length, 100)
  })

  test('every Inertia page is opened by the browser suite or excluded with a reason', ({
    assert,
  }) => {
    assert.deepEqual(
      onDisk.filter((page) => !visited.has(page) && !excluded.includes(page)),
      [],
      'ajouter ces pages à PAGES dans tests/browser/pages_registry.ts'
    )
  })

  test('the registry names no deleted page, and no page both visited and excluded', ({
    assert,
  }) => {
    assert.deepEqual(
      [...visited, ...excluded].filter((page) => !onDisk.includes(page)),
      []
    )
    assert.deepEqual(
      excluded.filter((page) => visited.has(page)),
      []
    )
  })
})
