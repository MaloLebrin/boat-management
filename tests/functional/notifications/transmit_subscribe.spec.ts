import { randomUUID } from 'node:crypto'
import { getActiveTest, test } from '@japa/runner'
import transmit from '@adonisjs/transmit/services/main'
import { truncateDb } from '#tests/utils/db'
import { UserFactory } from '#database/factories/user_factory'

const INVALID_CHANNEL_BODIES: { label: string; body: Record<string, unknown> }[] = [
  { label: 'missing', body: {} },
  { label: 'null', body: { channel: null } },
  { label: 'empty', body: { channel: '' } },
  { label: 'blank', body: { channel: '   ' } },
  { label: 'a number', body: { channel: 42 } },
  { label: 'a boolean', body: { channel: true } },
  { label: 'an array', body: { channel: ['notifications/1'] } },
  { label: 'an object', body: { channel: { name: 'notifications/1' } } },
]

/** Ouvre un vrai flux SSE : sans lui, Transmit refuse tout abonnement à cet `uid`. */
async function openStream(): Promise<string> {
  const uid = randomUUID()
  const controller = new AbortController()
  getActiveTest()?.cleanup(() => controller.abort())
  const baseUrl = `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`
  const response = await fetch(`${baseUrl}/__transmit/events?uid=${uid}`, {
    signal: controller.signal,
  })
  if (!response.ok) throw new Error(`SSE stream refused: ${response.status}`)
  return uid
}

test.group('Transmit — POST /__transmit/subscribe (#1198)', (group) => {
  group.each.setup(() => truncateDb())

  test('answers 400 when the channel is {label}')
    .with(INVALID_CHANNEL_BODIES)
    .run(async ({ client }, { body }) => {
      const user = await UserFactory.with('organization').create()
      const uid = await openStream()

      const response = await client
        .post('/__transmit/subscribe')
        .json({ uid, ...body })
        .loginAs(user)

      response.assertStatus(400)
    })

  test('answers 400 to an anonymous request without a channel', async ({ client }) => {
    const response = await client.post('/__transmit/subscribe').json({})

    response.assertStatus(400)
  })

  test('subscribes a user to their own channel, then unsubscribes them', async ({
    assert,
    client,
  }) => {
    const user = await UserFactory.with('organization').create()
    const uid = await openStream()
    const channel = `notifications/${user.id}`

    const subscribed = await client
      .post('/__transmit/subscribe')
      .json({ uid, channel })
      .loginAs(user)
    subscribed.assertStatus(204)
    assert.deepEqual(transmit.getSubscribersFor(channel), [uid])

    const unsubscribed = await client
      .post('/__transmit/unsubscribe')
      .json({ uid, channel })
      .loginAs(user)
    unsubscribed.assertStatus(204)
    assert.deepEqual(transmit.getSubscribersFor(channel), [])
  })

  test("still refuses another user's channel, logged in or anonymous", async ({
    assert,
    client,
  }) => {
    const owner = await UserFactory.with('organization').create()
    const intruder = await UserFactory.with('organization').create()
    const uid = await openStream()
    const channel = `notifications/${owner.id}`

    const asIntruder = await client
      .post('/__transmit/subscribe')
      .json({ uid, channel })
      .loginAs(intruder)
    asIntruder.assertStatus(400)

    const anonymous = await client.post('/__transmit/subscribe').json({ uid, channel })
    anonymous.assertStatus(400)

    assert.deepEqual(transmit.getSubscribersFor(channel), [])
  })

  test('POST /__transmit/unsubscribe does not crash when the channel is {label}')
    .with(INVALID_CHANNEL_BODIES)
    .run(async ({ client }, { body }) => {
      const user = await UserFactory.with('organization').create()
      const uid = await openStream()

      const response = await client
        .post('/__transmit/unsubscribe')
        .json({ uid, ...body })
        .loginAs(user)

      response.assertStatus(204)
    })
})
