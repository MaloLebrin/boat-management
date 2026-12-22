import { randomUUID } from 'node:crypto'
import { getActiveTest, test } from '@japa/runner'

const INVALID_QUERIES: { label: string; query: string }[] = [
  { label: 'missing', query: '' },
  { label: 'empty', query: '?uid=' },
  { label: 'blank', query: '?uid=%20%20' },
  { label: 'an array', query: '?uid[]=a' },
  { label: 'an object', query: '?uid[name]=a' },
]

/** `fetch` rend la main dès les en-têtes : un flux SSE ne se termine jamais. */
function openStream(query: string): Promise<Response> {
  const controller = new AbortController()
  getActiveTest()?.cleanup(() => controller.abort())
  const baseUrl = `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`
  return fetch(`${baseUrl}/__transmit/events${query}`, { signal: controller.signal })
}

test.group('Transmit — GET /__transmit/events (#1245)', () => {
  test('answers 400 when the uid is {label}')
    .with(INVALID_QUERIES)
    .run(async ({ assert }, { query }) => {
      const response = await openStream(query)

      assert.equal(response.status, 400)
    })

  test('opens the stream of a client that sends its uid', async ({ assert }) => {
    const response = await openStream(`?uid=${randomUUID()}`)

    assert.equal(response.status, 200)
    assert.include(response.headers.get('content-type') ?? '', 'text/event-stream')
  })
})
