import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Accords pour les relances du simulateur, et bateau complet sur le lead (#1314).
 *
 * Les leads existants n'ont pas d'accord, donc plus aucune relance. Celles
 * programmées avant #1310 attendent en file déjà rédigées et ne relisent pas le
 * lead : leur clé passe `completed`, que `SendEmail` lit avant d'envoyer.
 */
export default class extends BaseSchema {
  protected tableName = 'simulator_follow_up_consents'

  async up() {
    this.schema.alterTable('simulator_leads', (table) => {
      table.integer('year_built').nullable()
      table.string('navigation_category', 1).nullable()
    })

    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery)
      table
        .uuid('simulator_lead_id')
        .notNullable()
        .references('id')
        .inTable('simulator_leads')
        .onDelete('CASCADE')
        .index()
      table.timestamp('requested_at').notNullable()
      table.timestamp('confirmed_at').nullable()
      table.timestamp('withdrawn_at').nullable()
    })

    this.defer(async (db) => {
      await db
        .from('queue_dedup_keys')
        .where('key', 'like', 'simulator-nurture-%')
        .whereNot('status', 'completed')
        .update({ status: 'completed', updated_at: db.raw('now()') })
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.alterTable('simulator_leads', (table) => {
      table.dropColumn('year_built')
      table.dropColumn('navigation_category')
    })
  }
}
