import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import {
  LENGTH_M_TO_DOUBLE_SQL,
  LENGTH_M_TO_INTEGER_SQL,
} from '#database/migrations/1914000000000_alter_simulator_leads_length_m_to_double'

async function lengthOf(trx: TransactionClientContract, id: string): Promise<unknown> {
  const row = await trx.from('simulator_leads').select('length_m').where('id', id).firstOrFail()
  return row.length_m
}

/** Le SQL de la migration est rejoué dans une transaction annulée à la fin. */
test.group('Migration — simulator_leads.length_m décimale (#1276)', () => {
  test('down() tronque les décimales, up() conserve les longueurs entières', async ({ assert }) => {
    const trx = await db.transaction()
    try {
      const decimal = await SimulatorLeadFactory.client(trx).merge({ lengthM: 8.5 }).create()
      const whole = await SimulatorLeadFactory.client(trx).merge({ lengthM: 12 }).create()
      // Lecture brute, sans le modèle : un `decimal` reviendrait en chaîne ici.
      assert.strictEqual(await lengthOf(trx, decimal.id), 8.5)

      await trx.rawQuery(LENGTH_M_TO_INTEGER_SQL)
      assert.strictEqual(await lengthOf(trx, decimal.id), 8)
      assert.strictEqual(await lengthOf(trx, whole.id), 12)

      await trx.rawQuery(LENGTH_M_TO_DOUBLE_SQL)
      assert.strictEqual(await lengthOf(trx, whole.id), 12)
    } finally {
      await trx.rollback()
    }
  })
})
