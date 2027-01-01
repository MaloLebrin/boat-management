import Boat from '#models/boat'
import BoatBudgetEntry from '#models/boat_budget_entry'
import BoatMaintenanceEvent from '#models/boat_maintenance_event'
import Client from '#models/client'
import { withTrashed } from '#models/mixins/soft_deletes'
import type PendingImport from '#models/pending_import'
import { boatDuplicateKeys } from '#services/boat_import_service'
import { clientDuplicateKeys } from '#services/client_import_service'
import { expenseDuplicateKey } from '#services/expense_import_service'
import type {
  BoatImportRow,
  ClientImportRow,
  ExpenseImportRow,
  MaintenanceImportRow,
} from '#shared/types/csv'
import type { DateTime } from 'luxon'

function personKey(person: { firstName: string; lastName: string }): string {
  return `name:${person.firstName.trim()} ${person.lastName.trim()}`.toLowerCase()
}

function clientKeys(
  client: Parameters<typeof clientDuplicateKeys>[0] & { firstName: string; lastName: string }
) {
  const keys = clientDuplicateKeys(client)
  // Sans e-mail ni téléphone, il ne reste que le nom pour reconnaître la fiche.
  return keys.length > 0 ? keys : [personKey(client)]
}

function maintenanceKey(performedAt: string | null, subject: string, title: string): string {
  return `${performedAt}|${subject}|${title.trim().toLowerCase()}`
}

/**
 * Garde-fou de la relance d'un import par le support (#1365) : le client, ou un
 * collègue, a pu recommencer entre-temps. L'aperçu a déjà écarté les doublons
 * de l'époque ; il suffit donc de chercher les lignes du fichier parmi ce qui a
 * été créé **depuis**. Une seule suffit à refuser : un nouvel aperçu, lui,
 * marquera les doublons ligne à ligne.
 */
export default class CsvImportReplayGuardService {
  async isAlreadyImported(pending: PendingImport, organizationId: number): Promise<boolean> {
    const since = pending.createdAt
    switch (pending.type) {
      case 'boats': {
        const created = await withTrashed(
          Boat.query()
            .select('name', 'registrationNumber')
            .where('organizationId', organizationId)
            .where('createdAt', '>=', since.toJSDate())
        )
        const rows = pending.rows as BoatImportRow[]
        return this.#overlap(created.flatMap(boatDuplicateKeys), rows.flatMap(boatDuplicateKeys))
      }
      case 'clients': {
        const created = await Client.query()
          .select('firstName', 'lastName', 'email', 'phone')
          .where('organizationId', organizationId)
          .where('createdAt', '>=', since.toJSDate())
        const rows = pending.rows as ClientImportRow[]
        return this.#overlap(created.flatMap(clientKeys), rows.flatMap(clientKeys))
      }
      case 'expenses':
        return this.#expenses(pending.boatId, pending.rows as ExpenseImportRow[], since)
      case 'maintenance':
        return this.#maintenance(pending.boatId, pending.rows as MaintenanceImportRow[], since)
    }
  }

  async #expenses(boatId: number | null, rows: ExpenseImportRow[], since: DateTime) {
    if (boatId === null) return false
    const created = await BoatBudgetEntry.query()
      .select('date', 'label', 'amount')
      .where('boatId', boatId)
      .where('createdAt', '>=', since.toJSDate())
    return this.#overlap(
      created.map((entry) =>
        expenseDuplicateKey(entry.date.toISODate() ?? '', entry.label, Number(entry.amount))
      ),
      rows.map((row) => expenseDuplicateKey(row.date, row.label, row.amount))
    )
  }

  async #maintenance(boatId: number | null, rows: MaintenanceImportRow[], since: DateTime) {
    if (boatId === null) return false
    const created = await BoatMaintenanceEvent.query()
      .select('performedAt', 'subject', 'title')
      .where('boatId', boatId)
      .where('createdAt', '>=', since.toJSDate())
    return this.#overlap(
      created.map((event) =>
        maintenanceKey(event.performedAt.toISODate(), event.subject, event.title)
      ),
      rows.map((row) => maintenanceKey(row.performedAt, row.subject, row.title))
    )
  }

  #overlap(existing: string[], incoming: string[]): boolean {
    const seen = new Set(existing)
    return incoming.some((key) => seen.has(key))
  }
}
