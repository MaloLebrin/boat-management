import { CSV_IMPORT_MAX_ROWS } from '#shared/constants/csv_import'
import type {
  AliasedParseResult,
  CsvPreviewRowKeys,
  CsvRowErrorKey,
  ParsedTable,
} from '#shared/types/csv'
import { normalizeImportToken } from '#services/table_file_parser_service'

/**
 * Squelette commun des imports aux en-têtes tolérantes (#872) : `boats` et
 * `clients` suivent le même chemin que les dépenses — plafond de lignes, alias
 * FR/EN des en-têtes, validation ligne à ligne. Seuls les en-têtes et la
 * validation d'une ligne changent d'un type à l'autre.
 */

/**
 * Ramène les en-têtes du fichier aux clés canoniques via `aliases` (clés
 * normalisées). Une colonne inconnue vaut `null` et est ignorée ; la première
 * colonne qui correspond à une clé la prend.
 */
export function resolveAliasedHeaders<TKey extends string>(
  headers: string[],
  keys: readonly TKey[],
  aliases: Record<TKey, readonly string[]>,
  required: readonly TKey[]
): { canonical: (TKey | null)[]; missingHeaders: TKey[] } {
  const taken = new Set<TKey>()
  const canonical = headers.map((header) => {
    const token = normalizeImportToken(header)
    for (const key of keys) {
      if (!taken.has(key) && aliases[key].includes(token)) {
        taken.add(key)
        return key
      }
    }
    return null
  })
  const missingHeaders = required.filter((key) => !taken.has(key))
  return { canonical, missingHeaders }
}

export interface AliasedTableSpec<TKey extends string, TRow> {
  keys: readonly TKey[]
  aliases: Record<TKey, readonly string[]>
  required: readonly TKey[]
  validate: (raw: Record<string, string>) => { errors: CsvRowErrorKey[]; row: TRow | null }
}

/** Plafond, en-têtes puis validation ligne à ligne — voir `parseExpenseTable`. */
export function parseAliasedTable<TKey extends string, TRow>(
  table: ParsedTable,
  spec: AliasedTableSpec<TKey, TRow>
): AliasedParseResult<TRow> {
  const { headers, rows } = table

  if (rows.length > CSV_IMPORT_MAX_ROWS) {
    return {
      previewRows: [],
      validRows: [],
      parsed: [],
      totalRows: rows.length,
      missingHeaders: [],
      tooManyRows: true,
    }
  }

  const { canonical, missingHeaders } = resolveAliasedHeaders(
    headers,
    spec.keys,
    spec.aliases,
    spec.required
  )
  const previewRows: CsvPreviewRowKeys[] = []
  const validRows: TRow[] = []
  const parsed: (TRow | null)[] = []

  for (const [i, cells] of rows.entries()) {
    const raw: Record<string, string> = {}
    for (const [j, key] of canonical.entries()) {
      if (key !== null) raw[key] = cells[j] ?? ''
    }

    const { errors, row } =
      missingHeaders.length === 0 ? spec.validate(raw) : { errors: [], row: null }
    previewRows.push({
      line: i + 2,
      raw,
      errors,
      status: errors.length === 0 ? 'valid' : 'invalid',
    })
    parsed.push(row)
    if (row) validRows.push(row)
  }

  return {
    previewRows,
    validRows,
    parsed,
    totalRows: rows.length,
    missingHeaders,
    tooManyRows: false,
  }
}

/**
 * Marque `duplicate` les lignes dont l'une des clés est déjà prise (`seen`,
 * alimenté par l'existant en base) ou répète une ligne plus haute dans le
 * fichier. Une ligne sans clé n'est jamais un doublon.
 */
export function markDuplicatesByKeys<TRow>(
  result: AliasedParseResult<TRow>,
  seen: Set<string>,
  keysOf: (row: TRow) => string[]
): { validRows: TRow[]; duplicateRows: number } {
  const validRows: TRow[] = []
  let duplicateRows = 0
  for (const [index, row] of result.parsed.entries()) {
    if (!row) continue
    const keys = keysOf(row)
    if (keys.some((key) => seen.has(key))) {
      result.previewRows[index].status = 'duplicate'
      duplicateRows++
      continue
    }
    for (const key of keys) seen.add(key)
    validRows.push(row)
  }
  return { validRows, duplicateRows }
}

/** Texte optionnel borné : vide → `null`, trop long → erreur sur `column`. */
export function optionalText(
  raw: Record<string, string>,
  column: string,
  max: number,
  errors: CsvRowErrorKey[]
): string | null {
  const value = (raw[column] ?? '').trim()
  if (value === '') return null
  if (value.length > max) {
    errors.push({ column, key: 'flash.csv.rowErrors.tooLong', params: { max: String(max) } })
    return null
  }
  return value
}

/** Texte requis borné. */
export function requiredText(
  raw: Record<string, string>,
  column: string,
  max: number,
  errors: CsvRowErrorKey[]
): string | null {
  const value = (raw[column] ?? '').trim()
  if (value === '') {
    errors.push({ column, key: 'flash.csv.rowErrors.required' })
    return null
  }
  return optionalText(raw, column, max, errors)
}
