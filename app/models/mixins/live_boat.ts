import type { ChainableContract } from '@adonisjs/lucid/types/querybuilder'
import db from '@adonisjs/lucid/services/db'

/**
 * Restreint une lecture sur une table enfant de `boats` (incidents, documents,
 * alertes, sorties…) aux lignes dont le bateau n'est pas en corbeille (#1059).
 *
 * La corbeille (#858) ne pose que `boats.deleted_at` : les enfants restent en
 * base pour la restauration. Filtrer sur `organization_id` ne suffit donc pas,
 * et le scope par défaut de `Boat` ne s'applique qu'aux requêtes sur `boats`,
 * pas à un `preload('boat')` qui revient alors `null`.
 *
 * Fonctionne sur une requête de modèle comme sur `db.from(...)` : c'est le même
 * `EXISTS` corrélé, pour que les lignes et leurs agrégats (fonctions fenêtre,
 * `count`) excluent tous deux la corbeille.
 *
 * @param table nom (ou alias) de la table enfant dans la requête, qui porte `boat_id`.
 */
export function whereBoatAlive<Query extends ChainableContract>(
  query: Query,
  table: string
): Query {
  return query.whereExists(
    db
      .from('boats')
      .select(db.raw('1'))
      .whereColumn('boats.id', `${table}.boat_id`)
      .whereNull('boats.deleted_at')
  )
}
