import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Import en arrière-plan (#934) : au-delà de `CSV_IMPORT_ASYNC_THRESHOLD`
 * lignes, le `confirm` ne joue plus l'import dans la requête — il passe
 * l'attente à `queued` et le job `ProcessCsvImport` l'exécute.
 *
 * `queued_at` date la mise en file : une attente restée `queued` plus de
 * `CSV_IMPORT_QUEUED_STALE_HOURS` (worker arrêté) peut être annulée, sinon
 * l'écran d'import resterait bloqué sans issue.
 */
export default class extends BaseSchema {
  protected tableName = 'pending_imports'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('status', 32).notNullable().defaultTo('awaiting_confirmation')
      table.timestamp('queued_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('status')
      table.dropColumn('queued_at')
    })
  }
}
