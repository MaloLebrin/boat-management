import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Index sur `users.last_login_at` (#1121) : le tableau de bord du back-office
 * plateforme compte les utilisateurs actifs sur une fenêtre glissante
 * (`last_login_at >= …`) à chaque chargement de `/admin`.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.index(['last_login_at'], 'users_last_login_at_index')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['last_login_at'], 'users_last_login_at_index')
    })
  }
}
