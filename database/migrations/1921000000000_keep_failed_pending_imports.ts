import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Import en échec gardé pour le support (#1365) : l'échec du job
 * `ProcessCsvImport` supprimait l'attente, donc sa trace et toute relance
 * possible. Elle passe maintenant au statut `failed`.
 *
 * `failure_reason` est un code (`IMPORT_FAILURE_REASONS`), jamais le message
 * d'erreur : celui de PostgreSQL cite les valeurs du client. Les lignes sont
 * supprimées `CSV_IMPORT_FAILED_RETENTION_DAYS` jours après `failed_at` par
 * `PurgeFailedImports`.
 */
export default class extends BaseSchema {
  protected tableName = 'pending_imports'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('failed_at', { useTz: true }).nullable()
      table.string('failure_reason', 32).nullable()
    })
  }

  async down() {
    // Sans ce lot, un statut `failed` se lirait comme un import à confirmer.
    this.defer(async (db) => {
      await db.from(this.tableName).where('status', 'failed').delete()
    })
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('failure_reason')
      table.dropColumn('failed_at')
    })
  }
}
