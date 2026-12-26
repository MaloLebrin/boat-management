import { test } from '@japa/runner'
import type { Page } from 'playwright'
import FeatureFlag from '#models/feature_flag'
import FeatureFlagOverride from '#models/feature_flag_override'
import Organization from '#models/organization'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  clickAndConfirm,
  createPlatformAdmin,
  openSecondBrowser,
  openAdminSection,
} from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

async function openFlag(page: Page, label: string, key: string): Promise<void> {
  await page.waitForLoadState('networkidle')
  await openAdminSection(page, 'Feature flags', '/admin/feature-flags')
  await page.getByRole('link', { name: label, exact: true }).click()
  await page.waitForURL(`**/admin/feature-flags/${key}`)
  await page.getByRole('heading', { level: 1, name: label, exact: true }).waitFor()
}

test.group('E2E · Back-office : feature flags (#1272)', (group) => {
  group.each.setup(() => truncateDb())

  test("couper un flag pour tous retire l'écran au client, le rétablir le rend", async ({
    browserContext,
    browser,
    visit,
    assert,
  }) => {
    const customer = await createAdminUser('pro')
    await browserContext.loginAs(await createPlatformAdmin())
    const customerContext = await openSecondBrowser(browser)
    await customerContext.loginAs(customer)

    const customerPage = await customerContext.visit('/settings/me')
    const tagsLink = customerPage.getByRole('link', { name: 'Tags', exact: true })
    await tagsLink.first().waitFor()

    const page = await visit('/admin')
    await openFlag(page, 'Tags', 'tags')
    const state = page.getByTestId('feature-flag-state')
    await state.getByText('Enabled (default)').waitFor()
    await clickAndConfirm(page, 'Disable for everyone', 'Confirm')
    await state.getByText('Disabled', { exact: true }).waitFor()
    const saved = await FeatureFlag.findByOrFail('flag', 'tags')
    assert.isFalse(saved.enabled)

    await customerPage.reload()
    // La navigation des réglages est là, mais sans l'entrée « Tags ».
    await customerPage.getByRole('link', { name: 'Notifications', exact: true }).first().waitFor()
    assert.equal(await tagsLink.count(), 0)

    await clickAndConfirm(page, 'Enable for everyone', 'Confirm')
    await state.getByText('Enabled', { exact: true }).waitFor()
    await customerPage.reload()
    await tagsLink.first().waitFor()
    await customerContext.close()
  })

  test("une exception coupe l'import pour une seule organisation, la retirer le rend", async ({
    browserContext,
    browser,
    visit,
    assert,
  }) => {
    const excluded = await createAdminUser('pro')
    const other = await createAdminUser('pro')
    const organization = await Organization.findOrFail(excluded.organizationId!)
    await organization.merge({ name: 'Marina Exclue' }).save()
    const excludedBoat = await createBoatForUser(excluded)
    const otherBoat = await createBoatForUser(other)
    await browserContext.loginAs(await createPlatformAdmin())

    const excludedContext = await openSecondBrowser(browser)
    await excludedContext.loginAs(excluded)
    const excludedPage = await excludedContext.visit(`/boats/${excludedBoat.id}/budget`)
    const importLink = excludedPage.getByTestId('budget-import-button')
    await importLink.waitFor()

    const page = await visit('/admin')
    await openFlag(page, 'CSV / Excel import', 'csvImport')
    await page.getByPlaceholder('Name or slug').fill('Marina Exclue')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await page.getByTestId('feature-flag-search-results').getByText('Marina Exclue').waitFor()
    await page.getByRole('button', { name: 'Force off' }).click()
    const overrides = page.getByTestId('feature-flag-overrides')
    await overrides.getByText('Forced off').waitFor()
    const saved = await FeatureFlagOverride.findByOrFail('organizationId', organization.id)
    assert.equal(saved.flag, 'csvImport')
    assert.isFalse(saved.enabled)

    await excludedPage.reload()
    await excludedPage.getByRole('heading', { level: 1 }).waitFor()
    assert.equal(await importLink.count(), 0)

    const otherContext = await openSecondBrowser(browser)
    await otherContext.loginAs(other)
    const otherPage = await otherContext.visit(`/boats/${otherBoat.id}/budget`)
    await otherPage.getByTestId('budget-import-button').waitFor()
    await otherContext.close()

    await overrides.getByRole('button', { name: 'Remove' }).click()
    await page.getByText('No exception.').waitFor()
    assert.lengthOf(await FeatureFlagOverride.all(), 0)
    await excludedPage.reload()
    await importLink.waitFor()
    await excludedContext.close()
  })
})
