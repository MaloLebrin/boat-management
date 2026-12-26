import { test } from '@japa/runner'
import Organization from '#models/organization'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { truncateDb } from '#tests/utils/db'
import { createBoatForUser, createEnterpriseAdminUser } from '#tests/browser/helpers'
import { openSettingsSection, waitForMessage } from '#tests/browser/account_helpers'

/** PNG d'un pixel : le validateur lit les octets, pas l'extension. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

test.group('E2E · Image de marque', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreCloudinary())

  test('téléverser le logo, puis le supprimer', async ({ browserContext, visit, assert }) => {
    const cloudinary = swapFakeCloudinary({ prefix: 'logo' })
    const user = await createEnterpriseAdminUser()
    await browserContext.loginAs(user)
    // L'adresse rendue par le faux Cloudinary est demandée par le navigateur.
    await browserContext.route('https://res.cloudinary.com/**', (route) =>
      route.fulfill({ contentType: 'image/png', body: PNG })
    )

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'White label', '/settings/branding')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Upload logo' }).click()
    const picker = await chooser
    await picker.setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG })
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await waitForMessage(page, 'Logo updated.')

    const logo = page.locator('main img[src="https://res.cloudinary.com/logo-0.jpg"]')
    await logo.waitFor()
    const organization = await Organization.findOrFail(user.organizationId)
    assert.equal(organization.logoPublicId, 'logo-0')
    assert.deepEqual(cloudinary.uploaded, ['logo-0'])

    await page.getByRole('button', { name: 'Delete logo' }).click()
    await waitForMessage(page, 'Logo deleted.')
    await logo.waitFor({ state: 'detached' })
    await organization.refresh()
    assert.isNull(organization.logoUrl)
    assert.deepEqual(cloudinary.deletedPublicIds, ['logo-0'])
  })

  test('choisir un nom et une couleur, et retrouver ce nom sur sa page de réservation', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await createBoatForUser(user, {
      name: 'Ondine',
      publicBookingEnabled: true,
      publicBookingSlug: 'ondine',
    })
    await browserContext.loginAs(user)

    const page = await visit('/settings/branding')
    await page.waitForLoadState('networkidle')
    await page.locator('input[name="appName"]').fill('Ponant Manager')
    await page.getByRole('button', { name: 'Set custom colour' }).first().click()
    await page.locator('input[type="color"]').fill('#0a7d5c')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await waitForMessage(page, 'Appearance updated.')

    // Le nom remplace FleetAi dans l'interface sans recharger la page (#1285)…
    await page.waitForFunction(`document.title.endsWith(' - Ponant Manager')`)
    await page.locator('aside').getByText('Ponant Manager').first().waitFor()
    // … et dès le HTML du serveur.
    const response = await page.request.get('/dashboard')
    assert.match(await response.text(), /<title[^>]*>[^<]* - Ponant Manager<\/title>/)

    const organization = await Organization.findOrFail(user.organizationId)
    assert.equal(organization.appName, 'Ponant Manager')
    assert.equal(organization.primaryColor, '#0a7d5c')

    await page.goto(`/book/${organization.slug}`)
    await page.getByText('Ponant Manager').first().waitFor()
  })
})
