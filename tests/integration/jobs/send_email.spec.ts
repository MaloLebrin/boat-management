import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import mail from '@adonisjs/mail/services/main'
import SendEmail, { type SendEmailPayload } from '#jobs/send_email'
import QueueDedupKey, { QUEUE_DEDUP_KEY_STATUSES } from '#models/queue_dedup_key'
import QueueDedupService from '#services/queue_dedup_service'

/**
 * `SendEmail` ne renvoie pas un e-mail déjà parti (#1060).
 *
 * Clé distincte par test : la suite `integration` partage une transaction.
 */

function payloadFor(dedupKey: string, extra: Partial<SendEmailPayload> = {}): SendEmailPayload {
  return { ...extra, to: 'skipper@example.com', subject: 'Bienvenue', text: 'Bonjour', dedupKey }
}

async function enqueue(dedup: QueueDedupService, key: string) {
  await dedup.enqueueUnique({
    key,
    jobName: SendEmail.name,
    queue: 'emails',
    payload: payloadFor(key),
    dispatch: async () => {},
  })
}

function jobFor(dedup: QueueDedupService, key: string, extra: Partial<SendEmailPayload> = {}) {
  const payload = payloadFor(key, extra)
  class TestJob extends SendEmail {
    get payload() {
      return payload
    }
  }
  return new TestJob(dedup)
}

test.group('SendEmail (#1060)', (group) => {
  group.each.teardown(() => mail.restore())

  test('sends the email and marks its key completed', async ({ assert }) => {
    const { messages } = mail.fake()
    const key = 'email:1060:first-run'
    const dedup = await app.container.make(QueueDedupService)
    await enqueue(dedup, key)

    await jobFor(dedup, key).execute()

    messages.assertSentCount(1)
    const row = await QueueDedupKey.findOrFail(key)
    assert.equal(row.status, QUEUE_DEDUP_KEY_STATUSES.COMPLETED)
  })

  test('a replay of a completed key sends nothing', async ({ assert }) => {
    const { messages } = mail.fake()
    const key = 'email:1060:replay'
    const dedup = await app.container.make(QueueDedupService)
    await enqueue(dedup, key)
    await jobFor(dedup, key).execute()

    await jobFor(dedup, key).execute()

    messages.assertSentCount(1)
    const row = await QueueDedupKey.findOrFail(key)
    assert.equal(row.status, QUEUE_DEDUP_KEY_STATUSES.COMPLETED)
  })

  test('a failing markCompleted after a sent email does not fail the job', async () => {
    const { messages } = mail.fake()
    const dedup = {
      isCompleted: async () => false,
      markRunning: async () => {},
      markCompleted: async () => {
        throw new Error('connection lost')
      },
    } as unknown as QueueDedupService

    // Un job qui lèverait ici serait rejoué, et l'e-mail renvoyé.
    await jobFor(dedup, 'email:1060:mark-completed-fails').execute()

    messages.assertSentCount(1)
  })

  test('a recurring email carries the one-click unsubscribe headers (#1318)', async ({
    assert,
  }) => {
    const { messages } = mail.fake()
    const dedup = await app.container.make(QueueDedupService)
    const url = 'https://app.test/emails/lifecycle/unsubscribe/jeton'

    await enqueue(dedup, 'email:1318:with-header')
    await jobFor(dedup, 'email:1318:with-header', { listUnsubscribeUrl: url }).execute()
    await enqueue(dedup, 'email:1318:without-header')
    await jobFor(dedup, 'email:1318:without-header').execute()

    const [recurring, plain] = messages.sent().map((message) => message.toObject().message)
    // Forme de la RFC 8058, celle que lisent les messageries.
    const headers = JSON.stringify(recurring.headers)
    assert.include(headers, `<${url}>`)
    assert.include(headers, 'List-Unsubscribe=One-Click')
    assert.notInclude(JSON.stringify(plain), 'List-Unsubscribe')
  })
})
