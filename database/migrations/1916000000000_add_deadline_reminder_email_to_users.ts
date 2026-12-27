import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Rappels d'échéance par e-mail (#1317) : tâches, documents, certifications.
 * Actifs par défaut, comme avant l'ajout du réglage : personne ne perd une
 * échéance au déploiement.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('deadline_reminder_email').notNullable().defaultTo(true)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('deadline_reminder_email')
    })
  }
}
