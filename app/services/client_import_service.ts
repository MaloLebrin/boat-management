import Client from '#models/client'
import AuditLogService from '#services/audit_log_service'
import {
  markDuplicatesByKeys,
  optionalText,
  parseAliasedTable,
  requiredText,
} from '#services/aliased_table_service'
import { normalizeImportToken } from '#services/table_file_parser_service'
import {
  CLIENT_HEADER_ALIASES,
  CLIENT_IMPORT_LIMITS,
  CONSENT_NO_TOKENS,
  CONSENT_YES_TOKENS,
  CSV_IMPORT_INSERT_CHUNK,
} from '#shared/constants/csv_import'
import {
  CLIENT_CSV_HEADERS,
  CLIENT_CSV_REQUIRED_HEADERS,
  type AliasedParseResult,
  type ClientImportRow,
  type CsvImportPreviewResult,
  type CsvImportTarget,
  type CsvRowErrorKey,
  type ParsedTable,
} from '#shared/types/csv'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'

/** Bornes partagées avec le guide d'import (`CLIENT_IMPORT_LIMITS`). */
const {
  nameMax: NAME_MAX,
  emailMax: EMAIL_MAX,
  phoneMax: PHONE_MAX,
  addressMax: ADDRESS_MAX,
  notesMax: NOTES_MAX,
} = CLIENT_IMPORT_LIMITS

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Oui → `true`, vide ou non → `false`, autre chose → `null` (erreur de ligne). */
export function parseConsent(value: string): boolean | null {
  const token = normalizeImportToken(value)
  if (CONSENT_YES_TOKENS.includes(token)) return true
  if (CONSENT_NO_TOKENS.includes(token)) return false
  return null
}

/**
 * Téléphone ramené à ses chiffres pour la comparaison : `+33 6 12 34 56 78`,
 * `0033612345678` et `06.12.34.56.78` désignent la même ligne.
 */
export function normalizePhone(phone: string): string {
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('33') && digits.length === 11) digits = `0${digits.slice(2)}`
  return digits
}

/** Clés de doublon d'un client : son e-mail (casse ignorée) et son téléphone. */
export function clientDuplicateKeys(client: {
  email: string | null
  phone: string | null
}): string[] {
  const keys: string[] = []
  const email = client.email?.trim().toLowerCase()
  if (email) keys.push(`email:${email}`)
  const phone = client.phone ? normalizePhone(client.phone) : ''
  if (phone) keys.push(`phone:${phone}`)
  return keys
}

export function validateClientRow(raw: Record<string, string>): {
  errors: CsvRowErrorKey[]
  row: ClientImportRow | null
} {
  const errors: CsvRowErrorKey[] = []

  const firstName = requiredText(raw, 'first_name', NAME_MAX, errors)
  const lastName = requiredText(raw, 'last_name', NAME_MAX, errors)

  const email = optionalText(raw, 'email', EMAIL_MAX, errors)
  if (email !== null && !EMAIL_PATTERN.test(email)) {
    errors.push({ column: 'email', key: 'flash.csv.rowErrors.emailInvalid' })
  }

  const gdprConsent = parseConsent(raw['gdpr_consent'] ?? '')
  if (gdprConsent === null) {
    errors.push({ column: 'gdpr_consent', key: 'flash.csv.rowErrors.consentInvalid' })
  }

  const phone = optionalText(raw, 'phone', PHONE_MAX, errors)
  const address = optionalText(raw, 'address', ADDRESS_MAX, errors)
  const notes = optionalText(raw, 'notes', NOTES_MAX, errors)

  if (errors.length > 0 || firstName === null || lastName === null || gdprConsent === null) {
    return { errors, row: null }
  }

  return {
    errors,
    row: { firstName, lastName, email, phone, address, notes, gdprConsent },
  }
}

export function parseClientTable(table: ParsedTable): AliasedParseResult<ClientImportRow> {
  return parseAliasedTable(table, {
    keys: CLIENT_CSV_HEADERS,
    aliases: CLIENT_HEADER_ALIASES,
    required: CLIENT_CSV_REQUIRED_HEADERS,
    validate: validateClientRow,
  })
}

/**
 * Import des clients du CRM (#872), type `clients`. Ouvert par
 * `canManageClients` (Entreprise ou module `crm_invoicing`) ; chaque import
 * confirmé laisse une entrée `import.run` au journal d'audit.
 */
@inject()
export default class ClientImportService {
  constructor(private auditLogService: AuditLogService) {}

  /**
   * Doublons : un client de l'organisation qui a déjà cet e-mail ou ce
   * téléphone, ou une ligne qui répète une ligne plus haute. Un client
   * anonymisé n'a plus ni l'un ni l'autre : il ne bloque rien.
   */
  async preparePreview(
    organizationId: number,
    table: ParsedTable
  ): Promise<CsvImportPreviewResult> {
    const result = parseClientTable(table)
    if (result.tooManyRows || result.missingHeaders.length > 0) {
      return { ...result, duplicateRows: 0 }
    }

    const existing = await Client.query()
      .select('email', 'phone')
      .where('organizationId', organizationId)
      .where((query) => query.whereNotNull('email').orWhereNotNull('phone'))
    const seen = new Set(existing.flatMap((client) => clientDuplicateKeys(client)))
    const { validRows, duplicateRows } = markDuplicatesByKeys(result, seen, clientDuplicateKeys)

    return { ...result, validRows, duplicateRows }
  }

  async importRows(
    target: CsvImportTarget,
    rows: ClientImportRow[],
    client?: TransactionClientContract
  ): Promise<void> {
    const now = DateTime.now()
    await (client ?? db).transaction(async (trx) => {
      for (let start = 0; start < rows.length; start += CSV_IMPORT_INSERT_CHUNK) {
        const chunk = rows.slice(start, start + CSV_IMPORT_INSERT_CHUNK)
        await Client.createMany(
          chunk.map((row) => ({
            organizationId: target.organizationId,
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            phone: row.phone,
            address: row.address,
            notes: row.notes,
            navigationPermitNumber: null,
            navigationPermitType: null,
            status: 'active' as const,
            gdprConsentAt: row.gdprConsent ? now : null,
          })),
          { client: trx }
        )
      }
    })

    await this.auditLogService.log({
      organizationId: target.organizationId,
      userId: target.userId,
      action: 'import.run',
      metadata: {
        type: 'clients',
        rows: rows.length,
        withConsent: rows.filter((row) => row.gdprConsent).length,
      },
      client,
    })
  }
}
