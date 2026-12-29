import { test } from '@japa/runner'
import { marketingPath } from '#shared/helpers/locale_path'

/**
 * #1281 — les cartes de « Choisis ton chemin » mènent à leur section. L'ancre de
 * l'application portait l'`id` de la racine Inertia (`app`) : le navigateur
 * retenait la racine et remontait en haut de la page. Seul le document complet
 * contient les deux, d'où un test dans un vrai navigateur.
 */

// Évalué comme string (pas de callback) : le tsconfig backend n'embarque pas la lib DOM.
const TARGET_TEST_ID = `document.querySelector(':target')?.getAttribute('data-testid')`
const ROOTS = `document.querySelectorAll('[id="app"]').length`

test.group('E2E · Ancres du guide Signal K (#1281)', () => {
  test('la carte {card} mène à la section {section}')
    .with([
      { card: 'install-path-plugin', section: 'install-plugin' },
      { card: 'install-path-app', section: 'install-app' },
    ])
    .run(async ({ visit, assert }, { card, section }) => {
      const page = await visit(marketingPath('installSignalK', 'en'))

      await page.getByTestId(card).click()

      assert.equal(await page.evaluate(TARGET_TEST_ID), section)
      assert.equal(await page.evaluate(ROOTS), 1, 'l’id de la racine Inertia est dupliqué')
    })
})
