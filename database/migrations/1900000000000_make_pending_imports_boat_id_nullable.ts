import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Import de flotte (#872) : les types `boats` et `clients` s'écrivent sur
 * l'organisation, pas sur un bateau — leur attente n'a pas de `boat_id`. La
 * clé étrangère (`ON DELETE CASCADE`) reste en place pour les imports
 * rattachés à un bateau.
 */
export default class extends BaseSchema {
  protected tableName = 'pending_imports'

  async up() {
    this.schema.raw(`ALTER TABLE ${this.tableName} ALTER COLUMN boat_id DROP NOT NULL`)
  }

  async down() {
    // Une attente sans bateau ne peut pas survivre au retour en `NOT NULL` :
    // elle n'est qu'un aperçu non confirmé, on la supprime.
    this.defer(async (db) => {
      await db.from(this.tableName).whereNull('boat_id').delete()
    })
    this.schema.raw(`ALTER TABLE ${this.tableName} ALTER COLUMN boat_id SET NOT NULL`)
  }
}
