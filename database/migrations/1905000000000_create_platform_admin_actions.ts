import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Journal des actions des admins plateforme (#1127).
 *
 * `audit_logs` ne convient pas : il est rattaché à une organisation et ses
 * clients le lisent. Ce journal-ci ne sort que par `/admin/actions`.
 *
 * **Pas de clé étrangère** sur `admin_user_id` ni sur `organization_id` : une
 * trace d'audit survit à la suppression de son auteur comme de sa cible.
 * `target_id` est une chaîne : la cible peut être une clé de flag, un id
 * numérique ou un uuid.
 */
export default class extends BaseSchema {
  protected tableName = 'platform_admin_actions'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('admin_user_id').unsigned().notNullable()
      table.string('action', 64).notNullable()
      table.string('target_type', 32).notNullable()
      table.string('target_id', 64).notNullable()
      table.integer('organization_id').unsigned().nullable()
      table.jsonb('metadata').notNullable().defaultTo('{}')
      table.string('ip_address', 45).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()

      table.index(['created_at'])
      table.index(['admin_user_id'])
      table.index(['action'])
      table.index(['organization_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
