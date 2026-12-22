import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser } from '#tests/browser/helpers'

/**
 * #1194 — en-tête public d'un utilisateur connecté, de part et d'autre de 360 px.
 *
 * « Tableau de bord » ne tient pas dans l'en-tête sous ce seuil : le bouton y
 * est masqué et le menu mobile porte seul le lien.
 */

const HEADER_LINK = 'header a[href="/dashboard"]'
const DRAWER_LINK = '#public-nav-drawer a[href="/dashboard"]'

// Évalué comme string (pas de callback) : le tsconfig backend n'embarque pas la lib DOM.
// Débordement mesuré sur l'en-tête, nombre de lignes par les boîtes du texte.
const HEADER_LAYOUT_JS = `(() => {
  const range = document.createRange()
  range.selectNodeContents(document.querySelector('${HEADER_LINK} button'))
  const tops = Array.from(range.getClientRects(), (rect) => Math.round(rect.top))
  return {
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    lines: new Set(tops).size,
  }
})()`

interface HeaderLayout {
  overflow: number
  lines: number
}

test.group('E2E · En-tête public en largeur étroite (#1194)', (group) => {
  group.each.setup(() => truncateDb())

  test('{locale} : le bouton est masqué à 359 px et tient sur une ligne à 360 px')
    .with([
      { locale: 'fr', label: 'Tableau de bord' },
      { locale: 'en', label: 'Dashboard' },
    ])
    .run(async ({ visit, browserContext, assert }, { locale, label }) => {
      await browserContext.loginAs(await createAdminUser())
      const page = await visit(`/${locale}`)

      await page.setViewportSize({ width: 360, height: 740 })
      await page.locator(HEADER_LINK).waitFor({ state: 'visible' })
      await page.assertText(HEADER_LINK, label)
      const layout = (await page.evaluate(HEADER_LAYOUT_JS)) as HeaderLayout
      assert.equal(layout.lines, 1, 'le libellé passe sur plusieurs lignes')
      assert.isAtMost(layout.overflow, 0, 'la page déborde horizontalement')

      await page.setViewportSize({ width: 359, height: 740 })
      await page.locator(HEADER_LINK).waitFor({ state: 'hidden' })

      await page.locator('header button[aria-controls="public-nav-drawer"]').click()
      await page.locator(DRAWER_LINK).waitFor({ state: 'visible' })
      await page.assertText(DRAWER_LINK, label)
    })
})
