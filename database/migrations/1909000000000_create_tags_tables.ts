import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Tags des objets de la flotte (épopée #1156, socle #1157).
 *
 * - `tags` : le catalogue d'une organisation. `normalized_name` (minuscules,
 *   sans accents) porte l'unicité : « Urgent » et « urgent » sont un même tag.
 * - `taggings` : le lien entre un tag et un objet. Chaque lot d'entité taggable
 *   y ajoute **sa** colonne de clé étrangère nullable (`ON DELETE CASCADE`), et
 *   la contrainte `num_nonnulls(...) = 1` est reposée à chaque ajout : un lien
 *   vise exactement un objet. Pas de couple polymorphe `type`/`id` : on garde
 *   l'intégrité référentielle et la suppression en cascade.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('tags', (table) => {
      table.increments('id')
      table
        .integer('organization_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('organizations')
        .onDelete('CASCADE')
      table.string('name', 40).notNullable()
      table.string('normalized_name', 40).notNullable()
      table
        .enum('color', ['coral', 'mint', 'amber', 'violet', 'sky', 'lilac', 'peach'])
        .notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()

      table.unique(['organization_id', 'normalized_name'])
    })

    this.schema.createTable('taggings', (table) => {
      table.increments('id')
      table
        .integer('tag_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('tags')
        .onDelete('CASCADE')
      table.timestamp('created_at', { useTz: true }).notNullable()

      table.index(['tag_id'])
    })
  }

  async down() {
    this.schema.dropTable('taggings')
    this.schema.dropTable('tags')
  }
}
