import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Conseils et relances par e-mail (#1318) : premiers pas après l'inscription
 * et retour après une absence. Reçus par défaut, coupés par le lien de
 * désinscription ou dans `/settings/notifications`.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('lifecycle_emails').notNullable().defaultTo(true)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('lifecycle_emails')
    })
  }
}
