import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Tags des articles d'inventaire (épopée #1156, lot B #1163) : première entité
 * taggable. La contrainte `taggings_one_target` dit qu'un lien vise exactement
 * un objet ; chaque lot suivant la repose en y ajoutant sa colonne.
 */
export default class extends BaseSchema {
  protected tableName = 'taggings'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table
        .integer('inventory_item_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('inventory_items')
        .onDelete('CASCADE')
      table.unique(['tag_id', 'inventory_item_id'])
      table.index(['inventory_item_id'])
    })
    this.schema.raw(
      'ALTER TABLE taggings ADD CONSTRAINT taggings_one_target CHECK (num_nonnulls(inventory_item_id) = 1)'
    )
  }

  async down() {
    this.schema.raw('ALTER TABLE taggings DROP CONSTRAINT IF EXISTS taggings_one_target')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['tag_id', 'inventory_item_id'])
      table.dropIndex(['inventory_item_id'])
      table.dropColumn('inventory_item_id')
    })
  }
}
