import { BaseSchema } from '@adonisjs/lucid/schema'

/** Reporte l'année de `manufactured_at` dans un `year_built` vide (bornes du validateur). */
export const BACKFILL_YEAR_BUILT_SQL = `UPDATE boats
    SET year_built = EXTRACT(YEAR FROM manufactured_at)::int
  WHERE year_built IS NULL
    AND manufactured_at IS NOT NULL
    AND EXTRACT(YEAR FROM manufactured_at) BETWEEN 1800 AND 2200`

/**
 * `boats.manufactured_at` doublonnait `boats.year_built` sur la fiche coque
 * (#1176) : saisi mais lu nulle part. Avant de supprimer la colonne, son année
 * est reportée dans `year_built` quand celui-ci est vide, pour ne rien perdre.
 * Moteurs, voiles et gréements gardent leur propre `manufactured_at`.
 */
export default class extends BaseSchema {
  protected tableName = 'boats'

  async up() {
    this.defer(async (db) => {
      await db.rawQuery(BACKFILL_YEAR_BUILT_SQL)
    })
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('manufactured_at')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.date('manufactured_at').nullable()
    })
  }
}
