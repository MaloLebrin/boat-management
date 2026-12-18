import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Surcharge temporaire du quota IA d'une organisation (#1140).
 *
 * Posée depuis la fiche `/admin/organizations/:id` du back-office plateforme,
 * elle remplace le plafond mensuel du plan (`aiTokensPerMonth`) jusqu'à
 * `expires_at`, **obligatoire** : il n'y a pas de surcharge « illimitée ».
 *
 * Une ligne au plus par organisation (on la remplace, on la retire). Une ligne
 * expirée est simplement ignorée par `AiTokenQuotaService` : aucun job ne la
 * nettoie, elle sera remplacée par la prochaine surcharge.
 */
export default class extends BaseSchema {
  protected tableName = 'organization_ai_quota_overrides'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('organization_id')
        .unsigned()
        .notNullable()
        .unique()
        .references('id')
        .inTable('organizations')
        .onDelete('CASCADE')
      table.bigInteger('tokens_per_month').notNullable()
      table.timestamp('expires_at', { useTz: true }).notNullable()
      table
        .integer('created_by')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.index(['created_by'])
    })

    this.schema.raw(
      `ALTER TABLE ${this.tableName}
         ADD CONSTRAINT organization_ai_quota_overrides_tokens_positive
         CHECK (tokens_per_month > 0)`
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
