import { BoatImportConflictError } from '#exceptions/csv_errors'
import Boat from '#models/boat'
import Organization from '#models/organization'
import { withTrashed } from '#models/mixins/soft_deletes'
import AuditLogService from '#services/audit_log_service'
import BoatCatalogService from '#services/boat_catalog_service'
import QuotaService from '#services/quota_service'
import {
  markDuplicatesByKeys,
  optionalText,
  parseAliasedTable,
  requiredText,
} from '#services/aliased_table_service'
import { parseImportAmount } from '#services/expense_import_service'
import {
  BOAT_HEADER_ALIASES,
  BOAT_IMPORT_LIMITS,
  CSV_IMPORT_INSERT_CHUNK,
} from '#shared/constants/csv_import'
import {
  BOAT_CSV_HEADERS,
  BOAT_CSV_REQUIRED_HEADERS,
  type AliasedParseResult,
  type BoatImportRow,
  type CsvImportPreviewResult,
  type CsvImportTarget,
  type CsvRowErrorKey,
  type ParsedTable,
} from '#shared/types/csv'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/** Bornes partagées avec le guide d'import (`BOAT_IMPORT_LIMITS`). */
const {
  nameMin: NAME_MIN,
  nameMax: NAME_MAX,
  textMax: TEXT_MAX,
  identifierMax: IDENTIFIER_MAX,
  yearMin: YEAR_MIN,
  yearMax: YEAR_MAX,
  lengthMaxM: LENGTH_MAX_M,
} = BOAT_IMPORT_LIMITS

/** Année : un entier, éventuellement saisi `2015.0` par un tableur. */
function parseYear(value: string): number | null {
  const trimmed = value.trim()
  if (!/^\d{4}(\.0+)?$/.test(trimmed)) return null
  const year = Number.parseInt(trimmed, 10)
  return year >= YEAR_MIN && year <= YEAR_MAX ? year : null
}

/**
 * Pieds ou pouces : `40'`, `40′`, `40"`, `40 ft`, `40 pieds`, `40 pi`. À
 * refuser **avant** `parseImportAmount`, qui retire l'apostrophe comme
 * séparateur de milliers et lirait `40'` comme 40 m.
 */
const IMPERIAL_LENGTH = /['′"″]|\b(ft|feet|foot|pi|pieds?|in|inch(es)?)\b/i

/** Longueur en mètres, virgule ou point, unité `m` tolérée. */
function parseLength(value: string): number | null {
  if (IMPERIAL_LENGTH.test(value)) return null
  const parsed = parseImportAmount(value.replace(/m$/i, ''))
  if (parsed === null || parsed <= 0 || parsed > LENGTH_MAX_M) return null
  return parsed
}

export function validateBoatRow(raw: Record<string, string>): {
  errors: CsvRowErrorKey[]
  row: BoatImportRow | null
} {
  const errors: CsvRowErrorKey[] = []

  const name = requiredText(raw, 'name', NAME_MAX, errors)
  if (name !== null && name.length < NAME_MIN) {
    errors.push({
      column: 'name',
      key: 'flash.csv.rowErrors.tooShort',
      params: { min: String(NAME_MIN) },
    })
  }

  const rawYear = (raw['year_built'] ?? '').trim()
  const yearBuilt = rawYear === '' ? null : parseYear(rawYear)
  if (rawYear !== '' && yearBuilt === null) {
    errors.push({
      column: 'year_built',
      key: 'flash.csv.rowErrors.yearInvalid',
      params: { min: String(YEAR_MIN), max: String(YEAR_MAX) },
    })
  }

  const rawLength = (raw['length_m'] ?? '').trim()
  const lengthM = rawLength === '' ? null : parseLength(rawLength)
  if (rawLength !== '' && lengthM === null) {
    errors.push({ column: 'length_m', key: 'flash.csv.rowErrors.lengthInvalid' })
  }

  const row: BoatImportRow = {
    name: name ?? '',
    manufacturer: optionalText(raw, 'manufacturer', TEXT_MAX, errors),
    model: optionalText(raw, 'model', TEXT_MAX, errors),
    yearBuilt,
    lengthM,
    registrationNumber: optionalText(raw, 'registration_number', IDENTIFIER_MAX, errors),
    hullIdentificationNumber: optionalText(
      raw,
      'hull_identification_number',
      IDENTIFIER_MAX,
      errors
    ),
    homePort: optionalText(raw, 'home_port', TEXT_MAX, errors),
  }

  return errors.length > 0 ? { errors, row: null } : { errors, row }
}

export function parseBoatTable(table: ParsedTable): AliasedParseResult<BoatImportRow> {
  return parseAliasedTable(table, {
    keys: BOAT_CSV_HEADERS,
    aliases: BOAT_HEADER_ALIASES,
    required: BOAT_CSV_REQUIRED_HEADERS,
    validate: validateBoatRow,
  })
}

/**
 * Clés de doublon d'un bateau : son nom (casse ignorée) et, s'il en a une,
 * son immatriculation. Ce sont les deux identités qu'une organisation ne
 * peut pas porter deux fois — l'immatriculation par contrainte unique, le
 * nom par la réservation de la corbeille (#858).
 */
export function boatDuplicateKeys(boat: {
  name: string
  registrationNumber: string | null
}): string[] {
  const keys = [`name:${boat.name.trim().toLowerCase()}`]
  const registration = boat.registrationNumber?.trim()
  if (registration) keys.push(`reg:${registration.toLowerCase()}`)
  return keys
}

/**
 * Import de la flotte (#872), type `boats` : un bateau par ligne, rattaché à
 * l'organisation du demandeur. Le plafond `maxBoats` se vérifie **avant** la
 * confirmation (`QuotaService.boatImportOverflow`), puis à nouveau au
 * `confirm`.
 */
@inject()
export default class BoatImportService {
  constructor(
    private catalogService: BoatCatalogService,
    private auditLogService: AuditLogService,
    private quotaService: QuotaService
  ) {}

  /**
   * Parse, rapprochement de la marque avec le catalogue (`BENETEAU` →
   * `Bénéteau` ; une marque hors catalogue reste telle quelle), puis doublons :
   * un bateau de l'organisation — corbeille et bateaux vendus compris — qui
   * porte déjà ce nom ou cette immatriculation, ou une ligne répétée.
   */
  async preparePreview(
    organizationId: number,
    table: ParsedTable
  ): Promise<CsvImportPreviewResult> {
    const result = parseBoatTable(table)
    if (result.tooManyRows || result.missingHeaders.length > 0) {
      return { ...result, duplicateRows: 0 }
    }

    const matchBrand = await this.catalogService.createBrandMatcher()
    for (const row of result.parsed) {
      if (row?.manufacturer)
        row.manufacturer = matchBrand(row.manufacturer)?.name ?? row.manufacturer
    }

    const existing = await withTrashed(
      Boat.query().select('name', 'registrationNumber').where('organizationId', organizationId)
    )
    const seen = new Set(existing.flatMap((boat) => boatDuplicateKeys(boat)))
    const { validRows, duplicateRows } = markDuplicatesByKeys(result, seen, boatDuplicateKeys)

    return { ...result, validRows, duplicateRows }
  }

  /**
   * Insertion par lots, transaction unique (rollback global, comme les autres
   * types). Avant d'écrire, sous verrou de la ligne `organizations`
   * (`SELECT … FOR UPDATE`) :
   *
   * - le plafond `maxBoats` est recompté **dans** la transaction : deux
   *   confirmations concurrentes (deux onglets, ou le job et un `confirm`)
   *   s'attendent au lieu de passer toutes deux le contrôle ;
   * - les identités sont revérifiées, corbeille comprise (#858) : un nom ou
   *   une immatriculation pris entre l'aperçu et la confirmation lève
   *   `BoatImportConflictError`, rien n'est importé et un nouvel aperçu
   *   marquera la ligne en doublon.
   *
   * L'entrée d'audit part dans `client` s'il est fourni : le verrou de
   * `organizations` y est encore tenu, une autre connexion l'attendrait sans fin.
   */
  async importRows(
    target: CsvImportTarget,
    rows: BoatImportRow[],
    client?: TransactionClientContract
  ): Promise<void> {
    try {
      await (client ?? db).transaction(async (trx) => {
        const org = await Organization.query({ client: trx })
          .where('id', target.organizationId)
          .forUpdate()
          .firstOrFail()
        await this.quotaService.assertCanAddBoats(org, rows.length, trx)
        await this.assertIdentitiesFree(target.organizationId, rows, trx)

        for (let start = 0; start < rows.length; start += CSV_IMPORT_INSERT_CHUNK) {
          const chunk = rows.slice(start, start + CSV_IMPORT_INSERT_CHUNK)
          await Boat.createMany(
            chunk.map((row) => ({
              organizationId: target.organizationId,
              name: row.name,
              manufacturer: row.manufacturer,
              model: row.model,
              yearBuilt: row.yearBuilt,
              lengthM: row.lengthM,
              registrationNumber: row.registrationNumber,
              hullIdentificationNumber: row.hullIdentificationNumber,
              homePort: row.homePort,
            })),
            { client: trx }
          )
        }
      })
    } catch (error) {
      const err = error as { code?: unknown }
      if (err?.code === '23505') throw new BoatImportConflictError()
      throw error
    }

    await this.auditLogService.log({
      organizationId: target.organizationId,
      userId: target.userId,
      action: 'import.run',
      metadata: { type: 'boats', rows: rows.length },
      client,
    })
  }

  /** Même règle de doublon qu'à l'aperçu, rejouée dans la transaction. */
  private async assertIdentitiesFree(
    organizationId: number,
    rows: BoatImportRow[],
    trx: TransactionClientContract
  ): Promise<void> {
    const existing = await withTrashed(
      Boat.query({ client: trx })
        .select('name', 'registrationNumber')
        .where('organizationId', organizationId)
    )
    const taken = new Set(existing.flatMap((boat) => boatDuplicateKeys(boat)))
    if (rows.some((row) => boatDuplicateKeys(row).some((key) => taken.has(key)))) {
      throw new BoatImportConflictError()
    }
  }
}
