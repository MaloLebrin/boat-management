import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { BoatFactory } from '#database/factories/boat_factory'
import { BACKFILL_YEAR_BUILT_SQL } from '#database/migrations/1911500000000_drop_manufactured_at_from_boats'

/**
 * Suppression de `boats.manufactured_at`, doublon de `year_built` (#1176).
 *
 * La colonne est recréée le temps du test dans une transaction annulée à la
 * fin, pour rejouer le report d'année tel que la migration l'exécute.
 */
test.group('Migration — suppression de boats.manufactured_at (#1176)', () => {
  test('la colonne n’existe plus après les migrations', async ({ assert }) => {
    const row = await db
      .from('information_schema.columns')
      .select('column_name')
      .where({ table_name: 'boats', column_name: 'manufactured_at' })
      .first()
    assert.isNull(row ?? null)
  })

  test('reporte l’année de fabrication dans year_built vide, sans écraser une valeur saisie', async ({
    assert,
  }) => {
    const trx = await db.transaction()
    try {
      await trx.rawQuery('ALTER TABLE boats ADD COLUMN manufactured_at date NULL')

      const empty = await BoatFactory.client(trx)
        .with('organization')
        .merge({ yearBuilt: null })
        .create()
      const filled = await BoatFactory.client(trx)
        .with('organization')
        .merge({ yearBuilt: 2001 })
        .create()
      const neither = await BoatFactory.client(trx)
        .with('organization')
        .merge({ yearBuilt: null })
        .create()
      const absurd = await BoatFactory.client(trx)
        .with('organization')
        .merge({ yearBuilt: null })
        .create()

      await trx.rawQuery('UPDATE boats SET manufactured_at = ? WHERE id = ?', [
        '2015-06-01',
        empty.id,
      ])
      await trx.rawQuery('UPDATE boats SET manufactured_at = ? WHERE id = ?', [
        '1998-04-01',
        filled.id,
      ])
      await trx.rawQuery('UPDATE boats SET manufactured_at = ? WHERE id = ?', [
        '0042-01-01',
        absurd.id,
      ])

      await trx.rawQuery(BACKFILL_YEAR_BUILT_SQL)

      const years = await trx
        .from('boats')
        .select('id', 'year_built')
        .whereIn('id', [empty.id, filled.id, neither.id, absurd.id])
      const byId = new Map(
        years.map((r: { id: number; year_built: number | null }) => [r.id, r.year_built])
      )

      assert.equal(byId.get(empty.id), 2015)
      assert.equal(byId.get(filled.id), 2001)
      assert.isNull(byId.get(neither.id))
      assert.isNull(byId.get(absurd.id))
    } finally {
      await trx.rollback()
    }
  })
})
