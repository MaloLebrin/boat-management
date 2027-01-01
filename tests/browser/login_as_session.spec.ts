import { test } from '@japa/runner'
import { createPlatformAdmin, openSecondBrowser } from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * `loginAs()` d'@adonisjs/auth lance la pose du cookie de session sans
 * l'attendre : sur une machine chargée, `visit()` partait avant lui, en
 * anonyme. Ici la pose est ralentie, pour que la course soit perdue à coup sûr
 * si `tests/support/browser_login.ts` cesse de l'attendre.
 */
test.group('E2E · Connexion programmatique', (group) => {
  group.each.setup(() => truncateDb())

  test('loginAs() ne rend la main qu’une fois la session posée', async ({ browser, assert }) => {
    const context = await openSecondBrowser(browser)
    try {
      const setCookie = context.setCookie.bind(context)
      context.setCookie = async (...args) => {
        await new Promise((resolve) => setTimeout(resolve, 1000))
        return setCookie(...args)
      }

      await context.loginAs(await createPlatformAdmin())
      const response = await context.request.get('/admin/organizations')

      assert.equal(response.status(), 200)
    } finally {
      await context.close()
    }
  })
})
