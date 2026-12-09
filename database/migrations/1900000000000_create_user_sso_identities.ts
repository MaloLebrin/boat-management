import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * SSO OIDC (#874, étape 1).
 *
 * - `user_sso_identities` : une identité Google / Microsoft liée à un compte.
 *   La clé `(provider, subject)` est l'identifiant stable chez l'IdP ; l'e-mail
 *   n'est qu'un instantané, il peut changer chez le fournisseur.
 * - `organizations.sso_domain` / `sso_auto_signup` : inscription par domaine.
 *   Un domaine n'appartient qu'à une organisation (index unique).
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('user_sso_identities', (table) => {
      table.increments('id')
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.string('provider', 32).notNullable()
      table.string('subject', 255).notNullable()
      table.string('email', 254).nullable()
      table.timestamp('last_login_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.unique(['provider', 'subject'])
      table.index(['user_id'])
    })

    this.schema.alterTable('organizations', (table) => {
      table.string('sso_domain', 253).nullable().unique()
      table.boolean('sso_auto_signup').notNullable().defaultTo(false)
    })
  }

  async down() {
    this.schema.alterTable('organizations', (table) => {
      table.dropUnique(['sso_domain'])
      table.dropColumn('sso_domain')
      table.dropColumn('sso_auto_signup')
    })
    this.schema.dropTable('user_sso_identities')
  }
}
