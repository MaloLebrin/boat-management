import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Tokens payés par la clé BYOK de l'organisation, décomptés à part (#1132).
 *
 * Le copilote d'une organisation qui a un fournisseur actif passe par sa
 * propre clé, sans réservation sur le quota. Son usage était pourtant émargé
 * dans `tokens_used`, que lisent le quota (`reserveTokens`) et la
 * notification 80 % / 100 % : une organisation `pro` qui parlait beaucoup au
 * copilote sur **sa** clé perdait les analyses, le diagnostic et le reste.
 *
 * `tokens_used` ne porte plus que les tokens payés par la clé de l'app ;
 * l'usage BYOK reste mesuré ici, pour les statistiques et le back-office.
 * Les lignes existantes gardent leur historique mélangé : on ne sait pas
 * reconstituer la part BYOK d'un mois passé.
 */
export default class extends BaseSchema {
  protected tableName = 'ai_token_usages'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.bigInteger('byok_tokens_used').unsigned().notNullable().defaultTo(0)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('byok_tokens_used')
    })
  }
}
