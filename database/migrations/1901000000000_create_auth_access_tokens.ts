import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * API publique v1 (#873) : jetons d'accès de `@adonisjs/auth`
 * (`DbAccessTokensProvider`), portés par l'**organisation** — ce sont des
 * jetons de service, pas des jetons d'utilisateur. `tokenable_id` pointe donc
 * sur `organizations.id` ; la suppression de l'organisation emporte ses jetons.
 *
 * Schéma imposé par le provider (colonnes `type`, `hash`, `abilities`,
 * `last_used_at`, `expires_at`). `created_by_user_id` trace l'admin qui a créé
 * le jeton, pour l'affichage dans `/settings/api`.
 */
export default class extends BaseSchema {
  protected tableName = 'auth_access_tokens'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('tokenable_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('organizations')
        .onDelete('CASCADE')
      table.string('type').notNullable()
      table.string('name').nullable()
      table.string('hash').notNullable()
      table.text('abilities').notNullable()
      table
        .integer('created_by_user_id')
        .nullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('last_used_at', { useTz: true }).nullable()
      table.timestamp('expires_at', { useTz: true }).nullable()

      table.index(['tokenable_id', 'type'])
      table.index(['created_by_user_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
