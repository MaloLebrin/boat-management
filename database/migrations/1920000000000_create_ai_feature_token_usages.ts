import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Ventilation par feature des tokens IA des organisations (#1346).
 *
 * `ai_token_usages` reste la seule autorité du quota (réservation, plafond,
 * seuils) : une ligne par organisation et par mois, verrouillée à chaque appel.
 * Cette table n'est qu'un compteur de mesure pour le back-office, écrit dans la
 * même instruction SQL. Les mois antérieurs ne peuvent pas être ventilés.
 */
export default class extends BaseSchema {
  protected tableName = 'ai_feature_token_usages'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('organization_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('organizations')
        .onDelete('CASCADE')
      table.string('month', 7).notNullable()
      table.string('feature', 40).notNullable()
      table.bigInteger('tokens_used').notNullable().defaultTo(0)
      table.bigInteger('byok_tokens_used').notNullable().defaultTo(0)
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      table.unique(['organization_id', 'month', 'feature'])
      table.index(['month', 'feature'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
