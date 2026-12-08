/**
 * Seuils de couverture du backend (#860).
 *
 * `c8 check-coverage` ne connaît qu'un seuil global (ou par fichier) : il ne
 * sait pas dire « `app/services` ne descend pas sous X % ». Ce script lit le
 * `coverage-summary.json` produit par `c8 report` (reporter `json-summary`) et
 * vérifie à la fois le seuil global et un seuil par dossier critique.
 *
 * Les seuils sont des **planchers** posés juste sous la couverture mesurée sur
 * `main` (voir `docs/dev/testing.md`, « Couverture ») : un recul fait échouer
 * la CI. On les **monte** quand la couverture monte, on ne les baisse jamais.
 *
 * Usage :
 *   node scripts/check_backend_coverage.mjs [coverage/backend/coverage-summary.json]
 *
 * Écrit un tableau Markdown sur stdout (et dans `$GITHUB_STEP_SUMMARY` en CI),
 * sort en 1 si un seuil n'est pas atteint.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

export const METRICS = ['lines', 'statements', 'functions', 'branches']

/**
 * Mesuré par le job `coverage-backend` de la CI (fusion des shards, Node 24) le
 * 2026-12-08, `main` après #1070 — lignes / instructions / fonctions / branches :
 *   global        93,26 / 93,26 / 90,22 / 87,25
 *   app/services  93,04 / 93,04 / 93,89 / 86,70
 *   app/policies  100 partout
 * La mesure de référence est celle de la CI : un run local non shardé (Node 22)
 * compte ~1 point de fonctions de plus (91,06 % au global).
 * Seuil = mesure moins ~1 point, arrondi par défaut. `app/policies` garde
 * 2 points : 85 fonctions, une seule non appelée en coûte 1,2.
 */
export const THRESHOLDS = {
  'global': { lines: 92, statements: 92, functions: 89, branches: 86 },
  'app/services': { lines: 92, statements: 92, functions: 92, branches: 85 },
  'app/policies': { lines: 98, statements: 98, functions: 98, branches: 98 },
}

/**
 * Agrège un `coverage-summary.json` (clés = chemins absolus, plus `total`) par
 * groupe de seuils. `global` reprend le `total` calculé par c8 ; un dossier
 * additionne les fichiers dont le chemin relatif commence par `<dossier>/`.
 */
export function aggregate(summary, thresholds, root) {
  const groups = {}
  for (const name of Object.keys(thresholds)) {
    groups[name] = Object.fromEntries(METRICS.map((m) => [m, { covered: 0, total: 0 }]))
  }
  for (const [file, data] of Object.entries(summary)) {
    if (file === 'total') {
      if (groups.global) {
        for (const m of METRICS) {
          groups.global[m] = { covered: data[m].covered, total: data[m].total }
        }
      }
      continue
    }
    const rel = relative(root, file).split(sep).join('/')
    for (const name of Object.keys(thresholds)) {
      if (name === 'global' || !rel.startsWith(`${name}/`)) continue
      for (const m of METRICS) {
        groups[name][m].covered += data[m].covered
        groups[name][m].total += data[m].total
      }
    }
  }
  return groups
}

/** Pourcentage arrondi au centième ; un groupe vide vaut 100 %, comme chez istanbul. */
export function percent({ covered, total }) {
  return total === 0 ? 100 : Math.floor((covered / total) * 10_000) / 100
}

/**
 * Compare chaque groupe à ses seuils. Un dossier qui ne contient **aucun**
 * fichier est une erreur : un renommage ne doit pas désactiver son seuil en
 * silence.
 */
export function checkCoverage(summary, thresholds, root) {
  const groups = aggregate(summary, thresholds, root)
  const rows = []
  const failures = []
  for (const [name, minimums] of Object.entries(thresholds)) {
    const totalLines = groups[name].lines.total
    if (name !== 'global' && totalLines === 0) {
      failures.push(`${name} : aucun fichier mesuré (dossier renommé ou exclu ?)`)
    }
    for (const m of METRICS) {
      const actual = percent(groups[name][m])
      const min = minimums[m]
      const ok = min === undefined || actual >= min
      rows.push({ name, metric: m, actual, min, ok })
      if (!ok) failures.push(`${name} — ${m} : ${actual} % < seuil ${min} %`)
    }
  }
  return { rows, failures }
}

export function toMarkdown(rows) {
  const lines = [
    '### Couverture backend (c8)',
    '',
    '| Périmètre | Métrique | Mesuré | Seuil | |',
    '| --- | --- | ---: | ---: | --- |',
  ]
  for (const r of rows) {
    lines.push(
      `| ${r.name} | ${r.metric} | ${r.actual} % | ${r.min ?? '—'} % | ${r.ok ? '✅' : '❌'} |`
    )
  }
  lines.push(
    '',
    '_Mesuré arrondi **par défaut** au centième : peut afficher 0,01 point de moins que le résumé ' +
      'de c8 (arrondi au plus proche). Voulu : une valeur juste sous un seuil ne passe pas._'
  )
  return lines.join('\n') + '\n'
}

function main() {
  const file = resolve(process.argv[2] ?? 'coverage/backend/coverage-summary.json')
  const summary = JSON.parse(readFileSync(file, 'utf8'))
  const { rows, failures } = checkCoverage(summary, THRESHOLDS, process.cwd())
  const markdown = toMarkdown(rows)
  process.stdout.write(markdown)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown)
  if (failures.length > 0) {
    process.stderr.write(`\nSeuils de couverture non atteints :\n- ${failures.join('\n- ')}\n`)
    process.exitCode = 1
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
