import { test } from '@japa/runner'
import { ProcessCache, clearProcessCaches } from '#utils/process_cache'

test.group('ProcessCache (unit)', () => {
  test('loads once, then serves the cached value', async ({ assert }) => {
    const cache = new ProcessCache<number>(1000)
    let loads = 0
    const load = async () => ++loads

    assert.equal(await cache.remember('k', load), 1)
    assert.equal(await cache.remember('k', load), 1)
    assert.equal(await cache.remember('other', load), 2)
    assert.equal(loads, 2)
  })

  test('concurrent callers on a cold cache share a single load', async ({ assert }) => {
    const cache = new ProcessCache<number>(1000)
    let loads = 0
    const load = async () => ++loads

    const values = await Promise.all([cache.remember('k', load), cache.remember('k', load)])

    assert.deepEqual(values, [1, 1])
    assert.equal(loads, 1)
  })

  test('reloads once the TTL has elapsed', async ({ assert }) => {
    let now = 0
    const cache = new ProcessCache<number>(1000, { now: () => now })
    let loads = 0
    const load = async () => ++loads

    await cache.remember('k', load)
    now = 999
    assert.equal(await cache.remember('k', load), 1)
    now = 1000
    assert.equal(await cache.remember('k', load), 2)
  })

  test('does not keep a failed load', async ({ assert }) => {
    const cache = new ProcessCache<number>(1000)
    let attempts = 0
    const load = async () => {
      if (++attempts === 1) throw new Error('db down')
      return attempts
    }

    await assert.rejects(() => cache.remember('k', load), 'db down')
    assert.equal(await cache.remember('k', load), 2)
  })

  test('never holds more than maxEntries, expired entries leave first', async ({ assert }) => {
    let now = 0
    const cache = new ProcessCache<string>(1000, { maxEntries: 2, now: () => now })
    const loaded: string[] = []
    const load = (key: string) => async () => {
      loaded.push(key)
      return key
    }

    await cache.remember('a', load('a'))
    now = 500
    await cache.remember('b', load('b'))
    now = 1000
    // `a` est périmée : elle part, `b` reste.
    await cache.remember('c', load('c'))
    assert.equal(cache.size, 2)
    await cache.remember('b', load('b'))
    assert.deepEqual(loaded, ['a', 'b', 'c'])

    // Plus rien de périmé : la plus ancienne (`b`) cède sa place.
    await cache.remember('d', load('d'))
    assert.equal(cache.size, 2)
    await cache.remember('c', load('c'))
    await cache.remember('b', load('b'))
    assert.deepEqual(loaded, ['a', 'b', 'c', 'd', 'b'])
  })

  test('cached values are frozen, a caller cannot corrupt the shared entry', async ({ assert }) => {
    const cache = new ProcessCache<{ tags: string[] }[]>(1000)

    const rows = await cache.remember('k', async () => [{ tags: ['a'] }])

    assert.throws(() => rows.push({ tags: [] }))
    assert.throws(() => rows[0]!.tags.push('b'))
    assert.throws(() => {
      rows[0]!.tags = []
    })
  })

  test('clearProcessCaches empties every cache', async ({ assert }) => {
    const first = new ProcessCache<number>(1000)
    const second = new ProcessCache<number>(1000)
    let loads = 0
    const load = async () => ++loads
    await first.remember('k', load)
    await second.remember('k', load)

    clearProcessCaches()

    assert.equal(await first.remember('k', load), 3)
    assert.equal(await second.remember('k', load), 4)
  })
})
