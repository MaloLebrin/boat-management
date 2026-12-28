import { BaseSchema } from '@adonisjs/lucid/schema'

const TARGETS = [
  ['boat_generic_equipment_id', 'boat_generic_equipment'],
  ['boat_sail_id', 'boat_sails'],
  ['boat_battery_id', 'boat_batteries'],
  ['boat_safety_equipment_id', 'boat_safety_equipment'],
  ['boat_tank_id', 'boat_tanks'],
  ['boat_rig_id', 'boat_rigs'],
  ['boat_instrument_device_id', 'boat_instrument_devices'],
] as const

const PREVIOUS_COLUMNS = 'inventory_item_id, boat_engine_id, boat_engine_part_id'

/**
 * Tags des équipements (épopée #1156, lot D #1329). La contrainte
 * `taggings_one_target` est reposée avec les sept nouvelles colonnes.
 */
export default class extends BaseSchema {
  protected tableName = 'taggings'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      for (const [column, target] of TARGETS) {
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
    const columns = [PREVIOUS_COLUMNS, ...TARGETS.map(([column]) => column)].join(', ')
    this.schema.raw('ALTER TABLE taggings DROP CONSTRAINT IF EXISTS taggings_one_target')
    this.schema.raw(
      `ALTER TABLE taggings ADD CONSTRAINT taggings_one_target CHECK (num_nonnulls(${columns}) = 1)`
    )
  }

  async down() {
    this.schema.raw('ALTER TABLE taggings DROP CONSTRAINT IF EXISTS taggings_one_target')
    // Les liens de ce lot n'ont plus de cible une fois leurs colonnes retirées :
    // les garder ferait échouer la contrainte d'origine.
    this.schema.raw(`DELETE FROM taggings WHERE num_nonnulls(${PREVIOUS_COLUMNS}) = 0`)
    this.schema.alterTable(this.tableName, (table) => {
      for (const [column] of TARGETS) {
        table.dropUnique(['tag_id', column])
        table.dropIndex([column])
        table.dropColumn(column)
      }
    })
    this.schema.raw(
      `ALTER TABLE taggings ADD CONSTRAINT taggings_one_target CHECK (num_nonnulls(${PREVIOUS_COLUMNS}) = 1)`
    )
  }
}
