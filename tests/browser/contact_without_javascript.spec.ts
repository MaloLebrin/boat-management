import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import ContactMessage from '#models/contact_message'
import { truncateDb } from '#tests/utils/db'

/**
 * Formulaire de contact envoyé par le navigateur lui-même (#1246) : c'est ce
 * qui se passe avant l'hydratation, ou quand le JavaScript est bloqué.
 */
const MESSAGE = 'Une démo pour ma flotte de douze bateaux, merci.'

const WITHOUT_JAVASCRIPT = {
  javaScriptEnabled: false,
  baseURL: `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`,
}

// Évalué en chaîne : le tsconfig backend n'embarque pas la lib DOM.
const IS_HYDRATED = `Boolean(document.querySelector('#app')?.__vue_app__)`

test.group('E2E · Contact sans JavaScript (#1246)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('le message part avec ses choix et la confirmation est visible', async ({
    browser,
    assert,
  }) => {
    const context = await browser.newContext(WITHOUT_JAVASCRIPT)
    const page = await context.newPage()
    await page.goto('/fr/contact')

    await page.locator('label:has(input[name="subject"][value="pricing"])').click()
    await page.locator('label:has(input[name="fleetSize"][value="20+"])').click()
    await page.fill('#contact-first-name', 'Marc')
    await page.fill('#contact-last-name', 'Lefèvre')
    await page.fill('#contact-email', 'marc@marina-bleue.fr')
    await page.fill('#contact-message', MESSAGE)
    await page.click('#contact-form button[type="submit"]')
    await page.waitForURL('**/fr/contact#contact-form')

    assert.equal(await page.locator('#contact-form form').count(), 0)
    assert.isTrue(await page.locator('#contact-form .bg-mint-50').isVisible())

    const message = await ContactMessage.findByOrFail('email', 'marc@marina-bleue.fr')
    assert.equal(message.subject, 'pricing')
    assert.equal(message.fleetSize, '20+')
    assert.equal(message.message, MESSAGE)
    assert.equal(message.locale, 'fr')
    await context.close()
  })

  test('un envoi refusé rend la saisie et ses erreurs', async ({ browser, assert }) => {
    const context = await browser.newContext(WITHOUT_JAVASCRIPT)
    const page = await context.newPage()
    await page.goto('/fr/contact')

    await page.locator('label:has(input[name="subject"][value="pricing"])').click()
    await page.fill('#contact-first-name', 'Marc')
    await page.fill('#contact-email', 'marc@marina-bleue.fr')
    await page.fill('#contact-message', MESSAGE)
    await page.locator('input[name="consent"]').uncheck()
    await page.click('#contact-form button[type="submit"]')
    await page.waitForURL('**/contact#contact-form', { waitUntil: 'load' })
    await page.locator('#contact-form p.text-danger').first().waitFor()

    assert.equal(await page.inputValue('#contact-first-name'), 'Marc')
    assert.equal(await page.inputValue('#contact-message'), MESSAGE)
    assert.isTrue(await page.locator('input[name="subject"][value="pricing"]').isChecked())
    assert.isFalse(await page.locator('input[name="consent"]').isChecked())
    // Nom et consentement manquants, plus la ligne d'erreur générale.
    assert.equal(await page.locator('#contact-form form p.text-danger').count(), 3)
    assert.lengthOf(await ContactMessage.all(), 0)
    await context.close()
  })

  test("la saisie faite avant l'hydratation lui survit", async ({ browser, assert }) => {
    const context = await browser.newContext({ baseURL: WITHOUT_JAVASCRIPT.baseURL })
    const page = await context.newPage()
    let release = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route(
      (url) => url.pathname.endsWith('/inertia/app.ts'),
      async (route) => {
        await released
        await route.continue()
      }
    )
    await page.goto('/fr/contact', { waitUntil: 'commit' })
    await page.locator('label:has(input[name="subject"][value="pricing"])').click()
    await page.fill('#contact-first-name', 'Marc')
    await page.fill('#contact-message', MESSAGE)
    await page.locator('input[name="consent"]').uncheck()
    assert.isFalse(await page.evaluate(IS_HYDRATED))

    release()
    await page.waitForFunction(IS_HYDRATED)

    assert.equal(await page.inputValue('#contact-first-name'), 'Marc')
    assert.equal(await page.inputValue('#contact-message'), MESSAGE)
    assert.isTrue(await page.locator('input[name="subject"][value="pricing"]').isChecked())
    assert.isFalse(await page.locator('input[name="consent"]').isChecked())
    await context.close()
  })

  test('avec JavaScript, le choix et l’envoi passent toujours par la page', async ({
    visit,
    assert,
  }) => {
    const page = await visit('/fr/contact')
    await page.waitForLoadState('networkidle')
    await page.locator('label:has(input[name="subject"][value="pricing"])').click()
    await page.fill('#contact-first-name', 'Marc')
    await page.fill('#contact-last-name', 'Lefèvre')
    await page.fill('#contact-email', 'marc@marina-bleue.fr')
    await page.fill('#contact-message', MESSAGE)
    await page.click('#contact-form button[type="submit"]')
    await page.locator('#contact-form .bg-mint-50').waitFor()

    const message = await ContactMessage.findByOrFail('email', 'marc@marina-bleue.fr')
    assert.equal(message.subject, 'pricing')
  })
})
