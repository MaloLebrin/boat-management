import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import QueueStorageService from '#services/queue_storage_service'

/**
 * Mise à niveau du stockage de la queue vers `@boringnode/queue` 0.10 (#1165).
 *
 * Joue `QueueStorageService.upgrade()` sur des tables jetables, créées au
 * format de la 0.5 (dates de planification en `timestamptz`, sans colonnes de
 * déduplication), pour ne pas toucher aux vraies tables de la file.
 *
 * Le service ouvre ses propres transactions sur le client d'écriture : ces
 * tables vivent hors de la transaction globale de la suite, d'où le
 * `dropTableIfExists` avant et après chaque test.
 */

const TABLES = {
  jobsTable: 'queue_jobs_upgrade_probe',
  schedulesTable: 'queue_schedules_upgrade_probe',
}

function client() {
  return db.connection().getWriteClient()
}

async function dropProbeTables() {
  await client().schema.dropTableIfExists(TABLES.jobsTable)
  await client().schema.dropTableIfExists(TABLES.schedulesTable)
}

/** Tables telles que `@boringnode/queue` 0.5 les créait sur PostgreSQL. */
async function createLegacyTables() {
  await client().schema.createTable(TABLES.jobsTable, (table) => {
    table.string('id', 255).notNullable()
    table.string('queue', 255).notNullable()
    table.text('status').notNullable()
    table.text('data').notNullable()
    table.bigint('score').nullable()
    table.string('worker_id', 255).nullable()
    table.bigint('acquired_at').nullable()
    table.bigint('execute_at').nullable()
    table.bigint('finished_at').nullable()
    table.text('error').nullable()
    table.primary(['id', 'queue'])
  })
  await client().schema.createTable(TABLES.schedulesTable, (table) => {
    table.string('id', 255).primary()
    table.string('status', 50).notNullable().defaultTo('active')
    table.string('name', 255).notNullable()
    table.text('payload').notNullable()
    table.string('cron_expression', 255).nullable()
    table.bigint('every_ms').nullable()
    table.string('timezone', 100).notNullable().defaultTo('UTC')
    table.timestamp('from_date', { useTz: true }).nullable()
    table.timestamp('to_date', { useTz: true }).nullable()
    table.integer('run_limit').nullable()
    table.integer('run_count').notNullable().defaultTo(0)
    table.timestamp('next_run_at', { useTz: true }).nullable()
    table.timestamp('last_run_at', { useTz: true }).nullable()
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(client().fn.now())
    table.index(['status', 'next_run_at'])
  })
}

async function columnType(tableName: string, column: string): Promise<string | null> {
  const row: { data_type: string } | undefined = await client()
    .from('information_schema.columns')
    .select('data_type')
    .where({ table_name: tableName, column_name: column })
    .first()
  return row?.data_type ?? null
}

test.group('QueueStorageService.upgrade — stockage 0.5 → 0.10 (#1165)', (group) => {
  group.each.setup(async () => {
    await dropProbeTables()
    await createLegacyTables()
    return dropProbeTables
  })

  test('convertit les dates de planification en epoch ms sans les décaler', async ({ assert }) => {
    await client().table(TABLES.schedulesTable).insert({
      id: 'daily-purge',
      name: 'PurgeAuditLogs',
      payload: '{}',
      cron_expression: '0 3 * * *',
      timezone: 'Europe/Paris',
      next_run_at: '2026-12-20 03:00:00+01',
      last_run_at: '2026-12-19 03:00:00+01',
      created_at: '2026-04-21 10:00:00+00',
    })

    const result = await new QueueStorageService().upgrade(client(), TABLES)

    assert.isTrue(result.scheduleDatesConverted)
    for (const column of ['next_run_at', 'last_run_at', 'from_date', 'to_date', 'created_at']) {
      assert.equal(await columnType(TABLES.schedulesTable, column), 'bigint', column)
    }
    const row = await client().from(TABLES.schedulesTable).where('id', 'daily-purge').first()
    assert.equal(Number(row.next_run_at), Date.parse('2026-12-20T02:00:00Z'))
    assert.equal(Number(row.last_run_at), Date.parse('2026-12-19T02:00:00Z'))
    assert.equal(Number(row.created_at), Date.parse('2026-04-21T10:00:00Z'))
    assert.isNull(row.from_date)
  })

  test('ajoute la déduplication à queue_jobs sans toucher aux jobs en place', async ({
    assert,
  }) => {
    await client().table(TABLES.jobsTable).insert({
      id: 'job-1',
      queue: 'emails',
      status: 'pending',
      data: '{"id":"job-1","name":"SendEmail","payload":{}}',
      score: 5e13,
    })

    await new QueueStorageService().upgrade(client(), TABLES)

    for (const column of ['dedup_id', 'dedup_at', 'dedup_ttl']) {
      assert.isNotNull(await columnType(TABLES.jobsTable, column), column)
    }
    const { rows } = await client().raw(
      `select indexdef from pg_indexes where tablename = ? and indexname = ?`,
      [TABLES.jobsTable, `${TABLES.jobsTable}_dedup_uidx`]
    )
    assert.lengthOf(rows, 1)
    assert.include(rows[0].indexdef, 'UNIQUE')
    assert.include(rows[0].indexdef, '(queue, dedup_id)')

    const job = await client().from(TABLES.jobsTable).where('id', 'job-1').first()
    assert.equal(job.status, 'pending')
    assert.isNull(job.dedup_id)
  })

  test('rejouée, ne convertit plus rien', async ({ assert }) => {
    const service = new QueueStorageService()
    await service.upgrade(client(), TABLES)

    const again = await service.upgrade(client(), TABLES)

    assert.isFalse(again.scheduleDatesConverted)
    assert.equal(await columnType(TABLES.schedulesTable, 'next_run_at'), 'bigint')
  })

  test('les vraies tables de la file sont au format 0.10 après les migrations', async ({
    assert,
  }) => {
    assert.equal(await columnType('queue_schedules', 'next_run_at'), 'bigint')
    assert.equal(await columnType('queue_schedules', 'created_at'), 'bigint')
    assert.isNotNull(await columnType('queue_jobs', 'dedup_id'))
  })
})
