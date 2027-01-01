import { BaseSchema } from '@adonisjs/lucid/schema'

/** Tables des catalogues partagés, écrites à chaque déploiement par leurs seeders. */
const TABLES = [
  'boat_brands',
  'boat_models',
  'engine_brands',
  'engine_models',
  'engine_part_references',
  'equipment_brands',
  'equipment_models',
] as const

/**
 * Entrée créée ou corrigée depuis `/admin/catalogs` (#1362). Les seeders de
 * catalogue ne réécrivent pas une ligne qui porte cette date : sans elle, une
 * correction disparaîtrait au déploiement suivant.
 */
export default class extends BaseSchema {
  async up() {
    for (const tableName of TABLES) {
      this.schema.alterTable(tableName, (table) => {
        table.timestamp('admin_edited_at', { useTz: true }).nullable()
      })
    }
  }

  async down() {
    for (const tableName of TABLES) {
      this.schema.alterTable(tableName, (table) => {
        table.dropColumn('admin_edited_at')
      })
    }
  }
}
