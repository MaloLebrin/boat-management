import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Import de flotte (#872) : les types `boats` et `clients` s'écrivent sur
 * l'organisation, pas sur un bateau — leur attente n'a pas de `boat_id`. La
 * clé étrangère (`ON DELETE CASCADE`) reste en place pour les imports
 * rattachés à un bateau.
 *
 * `organization_id` fige l'organisation contre laquelle l'aperçu a vérifié
 * doublons et plafond : si le demandeur change d'organisation avant la
 * confirmation (ou avant le job), l'import est refusé au lieu d'écrire dans
 * une autre flotte. Nullable pour les attentes antérieures à la colonne.
 */
export default class extends BaseSchema {
  protected tableName = 'pending_imports'

  async up() {
    this.schema.raw(`ALTER TABLE ${this.tableName} ALTER COLUMN boat_id DROP NOT NULL`)
    this.schema.alterTable(this.tableName, (table) => {
      table
        .integer('organization_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('organizations')
        .onDelete('CASCADE')
        .index()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('organization_id')
    })
    // Une attente sans bateau ne peut pas survivre au retour en `NOT NULL` :
    // elle n'est qu'un aperçu non confirmé, on la supprime.
    this.defer(async (db) => {
      await db.from(this.tableName).whereNull('boat_id').delete()
    })
    this.schema.raw(`ALTER TABLE ${this.tableName} ALTER COLUMN boat_id SET NOT NULL`)
  }
}
