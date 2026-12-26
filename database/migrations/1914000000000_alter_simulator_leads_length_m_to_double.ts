import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Longueur décimale d'un lead du simulateur (#1276). La colonne était un
 * `integer` alors que le formulaire et le validateur acceptent 8,5 m : l'insert
 * échouait et le contact était perdu.
 *
 * `double precision` plutôt que `decimal(p, s)` : la valeur saisie est gardée
 * sans arrondi, et `pg` la rend en nombre, pas en chaîne.
 */
export const LENGTH_M_TO_DOUBLE_SQL =
  'ALTER TABLE simulator_leads ALTER COLUMN length_m TYPE double precision'

/**
 * Retour en arrière avec perte : la partie décimale est tronquée (8,5 → 8).
 * Tronquer plutôt qu'arrondir garde le lead dans sa tranche de coûts, dont les
 * bornes sont entières (8,5 arrondi à 9 passerait de « 6-9 » à « 9-12 »).
 */
export const LENGTH_M_TO_INTEGER_SQL =
  'ALTER TABLE simulator_leads ALTER COLUMN length_m TYPE integer USING floor(length_m)::integer'

export default class extends BaseSchema {
  async up() {
    this.schema.raw(LENGTH_M_TO_DOUBLE_SQL)
  }

  async down() {
    this.schema.raw(LENGTH_M_TO_INTEGER_SQL)
  }
}
