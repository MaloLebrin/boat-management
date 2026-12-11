import { test } from '@japa/runner'

test.group('Sitemap (functional)', () => {
  test('GET /sitemap.xml returns valid XML with all marketing URLs', async ({ client, assert }) => {
    const response = await client.get('/sitemap.xml')

    response.assertStatus(200)
    response.assertHeader('content-type', 'application/xml; charset=utf-8')

    const xml = response.text()

    // Toutes les pages marketing indexables, dans les deux locales.
    const expectedUrls = [
      'https://fleetai.fr/en',
      'https://fleetai.fr/fr',
      'https://fleetai.fr/en/pricing',
      'https://fleetai.fr/fr/tarifs',
      'https://fleetai.fr/en/maintenance-cost-simulator',
      'https://fleetai.fr/fr/simulateur-cout-entretien',
      'https://fleetai.fr/en/boat-maintenance-cost',
      'https://fleetai.fr/fr/cout-entretien-bateau',
      'https://fleetai.fr/en/engine-diagnosis-ai',
      'https://fleetai.fr/fr/diagnostic-panne-ia',
      'https://fleetai.fr/en/connected-boat-instruments',
      'https://fleetai.fr/fr/instruments-bateau-connectes',
      'https://fleetai.fr/en/engine-part-finder-ai',
      'https://fleetai.fr/fr/reference-piece-moteur-ia',
      'https://fleetai.fr/en/about',
      'https://fleetai.fr/fr/a-propos',
      'https://fleetai.fr/en/contact',
      'https://fleetai.fr/fr/contact',
      'https://fleetai.fr/en/privacy',
      'https://fleetai.fr/fr/confidentialite',
    ]
    for (const url of expectedUrls) {
      assert.include(xml, `<loc>${url}</loc>`)
    }

    // /design-system est une page interne : jamais exposée au SEO.
    assert.notInclude(xml, '/design-system')

    // Annotations hreflang (indexation multilingue) + x-default.
    assert.include(xml, 'xmlns:xhtml="http://www.w3.org/1999/xhtml"')
    assert.include(xml, 'hreflang="en"')
    assert.include(xml, 'hreflang="fr"')
    assert.include(xml, 'hreflang="x-default"')
  })
})
