import { test } from '@japa/runner'

/** Noms listés par l'index : chaque aperçu doit rendre, avec et sans marque. */
test.group('Aperçus des e-mails (/dev/mails)', () => {
  test('every listed preview renders, and none leaks a missing translation', async ({
    client,
    assert,
  }) => {
    const index = await client.get('/dev/mails')
    index.assertStatus(200)
    const names = [...index.text().matchAll(/\/dev\/mails\/([\w-]+)"/g)].map((match) => match[1])
    assert.isAbove(names.length, 40)

    for (const name of names) {
      for (const query of ['', '?brand=1']) {
        const response = await client.get(`/dev/mails/${name}${query}`)
        response.assertStatus(200)
        const html = response.text()
        assert.notMatch(html, /translation missing/i, name)
        assert.notMatch(html, />\s*(undefined|null|\[object Object\])\s*</, name)
      }
    }
  })

  test('an unknown preview is a 404', async ({ client }) => {
    const response = await client.get('/dev/mails/unknown')
    response.assertStatus(404)
  })
})
