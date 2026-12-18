import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Période offerte sans moyen de paiement (#1144).
 *
 * - `has_payment_method` : un moyen de paiement par défaut existe chez Stripe,
 *   sur l'abonnement ou sur le client. Recopié par la synchro (checkout,
 *   `customer.subscription.*`) et par `customer.updated`, l'événement qu'émet
 *   le portail client quand une carte devient le moyen par défaut. `false` par
 *   défaut : les lignes existantes se recalent au prochain événement Stripe.
 * - `free_period_reminded_for` : fin de la période offerte pour laquelle le
 *   rappel J-7 est déjà parti. C'est la garde d'idempotence du job : une
 *   nouvelle période offerte (autre date de fin) rouvre le rappel.
 */
export default class extends BaseSchema {
  protected tableName = 'subscriptions'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('has_payment_method').notNullable().defaultTo(false)
      table.timestamp('free_period_reminded_for').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns('has_payment_method', 'free_period_reminded_for')
    })
  }
}
