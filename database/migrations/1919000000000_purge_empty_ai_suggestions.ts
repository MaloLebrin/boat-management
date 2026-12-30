import { BaseSchema } from '@adonisjs/lucid/schema'

const SUGGESTION_KINDS = ['fleet_analysis', 'boat_suggestions', 'engine_suggestions']

/**
 * Analyses de suggestions vides (#1344). Jusqu'ici, une réponse illisible du
 * modèle était enregistrée comme une liste vide, avec son `context_hash` : le
 * job planifié tenait le scope pour traité tant que son contexte ne changeait
 * pas. Ces lignes ne portent aucune information ; les retirer laisse le
 * prochain run régénérer les scopes concernés.
 */
export default class extends BaseSchema {
  protected tableName = 'ai_analyses'

  async up() {
    this.defer(async (db) => {
      await db
        .from(this.tableName)
        .whereIn('kind', SUGGESTION_KINDS)
        .where('response_text', '[]')
        .delete()
    })
  }

  /** Rien à restaurer : les lignes supprimées étaient des listes vides. */
  async down() {}
}
