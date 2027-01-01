import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Annonces plateforme (#1364) : bandeau affiché dans l'app à toutes les
 * organisations ou à un plan. L'index porte sur la fin : la lecture, faite sur
 * les pages connectées, ne parcourt que les annonces non terminées.
 */
export default class extends BaseSchema {
  protected tableName = 'platform_announcements'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('kind', 20).notNullable()
      table.string('audience', 20).notNullable()
      table.string('message_fr', 280).notNullable()
      table.string('message_en', 280).notNullable()
      table.timestamp('starts_at').notNullable()
      table.timestamp('ends_at').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      table.index(['ends_at'], 'platform_announcements_ends_at_index')
      table.check('ends_at > starts_at', undefined, 'platform_announcements_dates_check')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
