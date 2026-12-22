import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import {
  createBoatForUser,
  createEnterpriseAdminUser,
  createPortForUser,
} from '#tests/browser/helpers'

/**
 * Le `<select>` de pays s'hydrate sans écart (#1190).
 *
 * Seul ce test voit le défaut : il faut le vrai ICU de Node **et** celui de
 * Chromium, qui ne donnent ni les mêmes libellés ni le même ordre.
 */
test.group('Browser | Liste des pays', (group) => {
  group.each.setup(() => truncateDb())

  test('aucun écart d’hydratation sur les formulaires bateau et port', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    const boat = await createBoatForUser(user)
    const port = await createPortForUser(user)
    await browserContext.loginAs(user)

    const mismatches: string[] = []
    browserContext.on('console', (message) => {
      if (/hydration/i.test(message.text())) mismatches.push(message.text())
    })

    for (const [url, select] of [
      ['/ports/new', '#country'],
      [`/ports/${port.id}/edit`, '#country'],
      ['/boats/new', '#flagCountry'],
      [`/boats/${boat.id}/edit`, '#flagCountry'],
    ]) {
      const page = await visit(url)
      await page.waitForLoadState('networkidle')
      assert.equal(await page.locator(`${select} option`).count(), 250, url)
      assert.deepEqual(mismatches, [], url)
      await page.close()
    }
  })
})
