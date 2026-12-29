import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'
import { mailboxSql } from '#utils/email_mailbox'

async function sameMailbox(a: string, b: string): Promise<boolean> {
  const row = await db
    .from(db.raw('(select ?::text as a, ?::text as b) addresses', [a, b]))
    .select(db.raw(`${mailboxSql('a')} = ${mailboxSql('b')} as same`))
    .first()
  return row.same
}

test.group('mailboxSql : deux adresses, une boîte (#1335)', () => {
  for (const [a, b] of [
    ['Skipper@Example.com', 'skipper@example.com'],
    ['Jean.Dupont+boat@gmail.com', 'jeandupont@gmail.com'],
    ['jean.dupont@googlemail.com', 'jeandupont@gmail.com'],
  ]) {
    test(`${a} et ${b} : la même`, async ({ assert }) => {
      assert.isTrue(await sameMailbox(a, b))
    })
  }

  for (const [a, b] of [
    ['jean.dupont@example.com', 'jeandupont@example.com'],
    ['jean+boat@example.com', 'jean@example.com'],
    ['jeandupont@gmail.com', 'jeandupont@example.com'],
    ['jean.dupont@gmail.com', 'jean.durand@gmail.com'],
  ]) {
    test(`${a} et ${b} : deux personnes`, async ({ assert }) => {
      assert.isFalse(await sameMailbox(a, b))
    })
  }
})
