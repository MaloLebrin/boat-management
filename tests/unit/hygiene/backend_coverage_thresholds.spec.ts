import { test } from '@japa/runner'

/**
 * Seuils de couverture backend (#860) : `scripts/check_backend_coverage.mjs`
 * lit le `coverage-summary.json` de c8 et applique un plancher global et un
 * plancher par dossier critique. Ces tests fixent ce qui ferait d'un seuil un
 * faux vert : un fichier compté dans le mauvais dossier, un dossier renommé qui
 * ne mesure plus rien, un arrondi qui laisse passer 68,999 % pour 69 %.
 */

interface Counter {
  covered: number
  total: number
}
type FileSummary = Record<'lines' | 'statements' | 'functions' | 'branches', Counter>
type Thresholds = Record<string, Partial<Record<keyof FileSummary, number>>>
interface Row {
  name: string
  metric: string
  actual: number
  min: number | undefined
  ok: boolean
}

// Spécifieur non littéral : le module est un .mjs sans déclarations de types.
const scriptUrl = new URL('../../../scripts/check_backend_coverage.mjs', import.meta.url).href
const { checkCoverage, percent, THRESHOLDS } = (await import(scriptUrl)) as {
  checkCoverage: (
    summary: Record<string, FileSummary>,
    thresholds: Thresholds,
    root: string
  ) => { rows: Row[]; failures: string[] }
  percent: (counter: Counter) => number
  THRESHOLDS: Thresholds
}

const ROOT = '/repo'

function file(covered: number, total: number): FileSummary {
  const c = { covered, total }
  return { lines: c, statements: c, functions: c, branches: c }
}

test.group('check_backend_coverage', () => {
  test('agrège un dossier sur ses seuls fichiers, préfixe de dossier exact', ({ assert }) => {
    const summary = {
      'total': file(70, 100),
      '/repo/app/services/a_service.ts': file(9, 10),
      '/repo/app/services/b_service.ts': file(1, 10),
      // `app/services_legacy` ne doit pas être compté dans `app/services`.
      '/repo/app/services_legacy/c.ts': file(0, 50),
    }
    const { rows, failures } = checkCoverage(
      summary,
      { 'global': { lines: 70 }, 'app/services': { lines: 50 } },
      ROOT
    )

    const services = rows.find((r) => r.name === 'app/services' && r.metric === 'lines')
    assert.equal(services?.actual, 50)
    assert.deepEqual(failures, [])
  })

  test('échoue sous le seuil, en nommant le périmètre et la métrique', ({ assert }) => {
    const summary = { 'total': file(60, 100), '/repo/app/policies/p.ts': file(6, 10) }
    const { failures } = checkCoverage(
      summary,
      { 'global': { lines: 61 }, 'app/policies': { branches: 60 } },
      ROOT
    )

    assert.lengthOf(failures, 1)
    assert.include(failures[0], 'global')
    assert.include(failures[0], 'lines')
  })

  test('un dossier sans aucun fichier mesuré est une erreur, pas un 100 % vert', ({ assert }) => {
    const summary = { 'total': file(80, 100), '/repo/app/services/a.ts': file(8, 10) }
    const { failures } = checkCoverage(summary, { 'app/policy': { lines: 0 } }, ROOT)

    assert.lengthOf(failures, 1)
    assert.include(failures[0], 'app/policy')
  })

  test("l'arrondi est par défaut : 68,999 % n'atteint pas 69 %", ({ assert }) => {
    assert.equal(percent({ covered: 68_999, total: 100_000 }), 68.99)
    assert.equal(percent({ covered: 0, total: 0 }), 100)
  })

  test('les seuils versionnés couvrent le global et les dossiers critiques de #860', ({
    assert,
  }) => {
    assert.includeMembers(Object.keys(THRESHOLDS), ['global', 'app/services', 'app/policies'])
    for (const minimums of Object.values(THRESHOLDS)) {
      for (const value of Object.values(minimums)) {
        assert.isAbove(value!, 0)
        assert.isAtMost(value!, 100)
      }
    }
  })
})
