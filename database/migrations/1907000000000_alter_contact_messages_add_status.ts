import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Traitement des messages de contact au back-office plateforme (#1136).
 *
 * `status` : `new` (à traiter), `handled` (traité) ou `archived`. Les messages
 * déjà reçus partent en `new`. `handled_at` / `handled_by` disent qui a clos
 * le message (traité ou archivé) et quand ; « rouvrir » les remet à `null`.
 * `handled_by` perd sa valeur si le compte de l'admin est supprimé.
 */
export default class extends BaseSchema {
  protected tableName = 'contact_messages'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('status', 16).notNullable().defaultTo('new')
      table.timestamp('handled_at', { useTz: true }).nullable()
      table
        .integer('handled_by')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')

      table.index(['status'], 'contact_messages_status_index')
      // Toute clé étrangère est indexée (`tests/integration/db/fk_indexes.spec.ts`).
      table.index(['handled_by'], 'contact_messages_handled_by_index')
    })
    this.schema.raw(
      `ALTER TABLE contact_messages ADD CONSTRAINT contact_messages_status_check
       CHECK (status IN ('new', 'handled', 'archived'))`
    )
  }

  async down() {
    this.schema.raw('ALTER TABLE contact_messages DROP CONSTRAINT contact_messages_status_check')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['handled_by'], 'contact_messages_handled_by_index')
      table.dropIndex(['status'], 'contact_messages_status_index')
      table.dropForeign(['handled_by'])
      table.dropColumn('handled_by')
      table.dropColumn('handled_at')
      table.dropColumn('status')
    })
  }
}
