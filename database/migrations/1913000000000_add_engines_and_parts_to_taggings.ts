import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Tags des moteurs et des pièces moteur (épopée #1156, lot C #1255). La
 * contrainte `taggings_one_target` est reposée avec les deux nouvelles colonnes.
 */
export default class extends BaseSchema {
  protected tableName = 'taggings'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      for (const [column, target] of [
        ['boat_engine_id', 'boat_engines'],
        ['boat_engine_part_id', 'boat_engine_parts'],
      ]) {
        table
          .integer(column)
          .unsigned()
          .nullable()
          .references('id')
          .inTable(target)
          .onDelete('CASCADE')
        table.unique(['tag_id', column])
        table.index([column])
      }
    })
    this.schema.raw('ALTER TABLE taggings DROP CONSTRAINT IF EXISTS taggings_one_target')
    this.schema.raw(
      'ALTER TABLE taggings ADD CONSTRAINT taggings_one_target CHECK (num_nonnulls(inventory_item_id, boat_engine_id, boat_engine_part_id) = 1)'
    )
  }

  async down() {
    this.schema.raw('ALTER TABLE taggings DROP CONSTRAINT IF EXISTS taggings_one_target')
    // Les liens de ce lot n'ont plus de cible une fois leurs colonnes retirées :
    // les garder ferait échouer la contrainte d'origine.
    this.schema.raw('DELETE FROM taggings WHERE inventory_item_id IS NULL')
    this.schema.alterTable(this.tableName, (table) => {
      for (const column of ['boat_engine_id', 'boat_engine_part_id']) {
        table.dropUnique(['tag_id', column])
        table.dropIndex([column])
        table.dropColumn(column)
      }
    })
    this.schema.raw(
      'ALTER TABLE taggings ADD CONSTRAINT taggings_one_target CHECK (num_nonnulls(inventory_item_id) = 1)'
    )
  }
}
