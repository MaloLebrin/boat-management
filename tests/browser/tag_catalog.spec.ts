import { test } from '@japa/runner'
import Tag from '#models/tag'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser } from '#tests/browser/helpers'
import { openSettingsSection } from '#tests/browser/account_helpers'

test.group('E2E · Catalogue de tags', (group) => {
  group.each.setup(() => truncateDb())

  test('créer, renommer et supprimer un tag du catalogue', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'Tags', '/settings/tags')
    await page.getByLabel('Name', { exact: true }).fill('Hivernage')
    // La pastille recouvre le bouton radio.
    await page.getByTestId('tag-form').getByTestId('tag-color-coral').check({ force: true })
    await page.getByRole('button', { name: 'Create tag' }).click()
    const list = page.getByTestId('tag-list')
    await list.getByText('Hivernage').waitFor()

    const tag = await Tag.findByOrFail('name', 'Hivernage')
    assert.equal(tag.color, 'coral')
    assert.equal(tag.organizationId, user.organizationId)

    await list.getByRole('button', { name: 'Edit' }).click()
    await page.locator(`#tag-${tag.id}-name`).fill('À hiverner')
    await list.getByRole('button', { name: 'Save' }).click()
    await list.getByText('À hiverner').waitFor()
    await tag.refresh()
    assert.equal(tag.name, 'À hiverner')

    await list.getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByText('No tags yet').waitFor()
    assert.isNull(await Tag.find(tag.id))
  })
})
