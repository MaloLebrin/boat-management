import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Accord pour les relances du simulateur, et bateau complet (#1314).
 *
 * Les leads existants n'ont pas d'accord : `null`, donc plus aucune relance.
 * Celles programmées avant #1310 attendent en file déjà rédigées et ne relisent
 * pas le lead : leur clé passe `completed`, que `SendEmail` lit avant d'envoyer.
 */
export default class extends BaseSchema {
  protected tableName = 'simulator_leads'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('follow_up_consent_at').nullable()
      table.integer('year_built').nullable()
      table.string('navigation_category', 1).nullable()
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
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('follow_up_consent_at')
      table.dropColumn('year_built')
      table.dropColumn('navigation_category')
    })
  }
}
