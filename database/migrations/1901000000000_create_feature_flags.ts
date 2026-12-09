import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Feature flags pilotés depuis le back-office plateforme (#1104).
 *
 * - `users.is_platform_admin` : accès à `/admin/*`. Posé uniquement par la
 *   commande `admin:grant`, jamais par un formulaire.
 * - `feature_flags` : **état global** d'un flag. Une ligne n'existe que si un
 *   admin plateforme a tranché ; sans ligne, c'est le défaut déclaré dans le
 *   code (`shared/constants/feature_flags.ts`) qui s'applique.
 * - `feature_flag_overrides` : **exception** pour une organisation (actif ou
 *   coupé), prioritaire sur l'état global.
 *
 * La base ne stocke que l'état : la liste des flags vit dans le code, une clé
 * inconnue en base est simplement ignorée.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('users', (table) => {
      table.boolean('is_platform_admin').notNullable().defaultTo(false)
    })

    this.schema.createTable('feature_flags', (table) => {
      table.string('flag', 64).primary()
      table.boolean('enabled').notNullable()
      table
        .integer('updated_by')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.index(['updated_by'])
    })

    this.schema.createTable('feature_flag_overrides', (table) => {
      table.increments('id')
      table.string('flag', 64).notNullable()
      table
        .integer('organization_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('organizations')
        .onDelete('CASCADE')
      table.boolean('enabled').notNullable()
      table
        .integer('updated_by')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.unique(['flag', 'organization_id'])
      table.index(['organization_id'])
      table.index(['updated_by'])
    })
  }

  async down() {
    this.schema.dropTable('feature_flag_overrides')
    this.schema.dropTable('feature_flags')
    this.schema.alterTable('users', (table) => {
      table.dropColumn('is_platform_admin')
    })
  }
}
