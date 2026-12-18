import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Suspension d'un compte par un admin plateforme (#1135). `null` = compte
 * actif. Un compte suspendu ne peut plus se connecter, et ses sessions sont
 * coupées. Index partiel : le filtre « suspendus » du back-office ne lit que
 * ces lignes, rares.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('suspended_at', { useTz: true }).nullable()
    })
    this.schema.raw(
      'create index users_suspended_at_index on users (suspended_at) where suspended_at is not null'
    )
  }

  async down() {
    this.schema.raw('drop index if exists users_suspended_at_index')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('suspended_at')
    })
  }
}
