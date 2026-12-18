import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Suspension d'un compte par un admin plateforme (#1135).
 *
 * `users.suspended_at` : `null` pour un compte actif. Renseignée, elle bloque
 * toute connexion (mot de passe, SSO, second facteur, remember-me) et le
 * middleware de session déconnecte le compte à sa requête suivante. Posée
 * uniquement depuis le back-office `/admin/users/:id`, jamais par un
 * formulaire client, et jamais sérialisée.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.timestamp('suspended_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('suspended_at')
    })
  }
}
