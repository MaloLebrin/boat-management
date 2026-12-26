import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Organization from '#models/organization'
import OrganizationAiKey from '#models/organization_ai_key'
import DataEncryptionService from '#services/data_encryption_service'
import { truncateDb } from '#tests/utils/db'
import { createEnterpriseAdminUser } from '#tests/browser/helpers'
import { waitForMessage } from '#tests/browser/account_helpers'

test.group('E2E · Réglages IA', (group) => {
  group.each.setup(() => truncateDb())

  test('enregistrer une clé IA, choisir son fournisseur, personnaliser, retirer la clé', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const secret = 'sk-ant-e2e-0123456789abcdef'
    const user = await createEnterpriseAdminUser()
    await browserContext.loginAs(user)
    const organization = await Organization.findOrFail(user.organizationId)

    const page = await visit('/settings/ai')
    await page.waitForLoadState('networkidle')
    const keyForm = page
      .locator('form')
      .filter({ has: page.getByRole('heading', { name: 'Claude API key' }) })
    await keyForm.locator('input[name="aiApiKey"]').fill(secret)
    await keyForm.getByRole('button', { name: 'Save key' }).click()
    await keyForm.getByText('A key is configured for your organisation.').waitFor()

    const key = await OrganizationAiKey.findByOrFail('organizationId', user.organizationId)
    assert.equal(key.provider, 'anthropic')
    const encryption = await app.container.make(DataEncryptionService)
    assert.notInclude(key.apiKeyEncrypted, secret)
    assert.equal(encryption.decrypt(key.apiKeyEncrypted)?.plainText, secret)
    assert.notInclude(await page.content(), secret)

    const provider = page.locator('select[name="aiProvider"]')
    await provider.selectOption('anthropic')
    await page.locator('main').getByRole('button', { name: 'Save', exact: true }).first().click()
    await waitForMessage(page, 'AI provider updated.')
    await organization.refresh()
    assert.equal(organization.aiProvider, 'anthropic')

    await page.locator('textarea[name="aiSystemPrompt"]').fill('Flotte de voiliers de régate.')
    // Les modèles proposés sont ceux du fournisseur qu'on vient de choisir.
    const models = page.locator('select[name="aiModelOverride"]')
    const model = await models.locator('option[value^="claude-"]').first().getAttribute('value')
    await models.selectOption(model)
    await page.locator('main').getByRole('button', { name: 'Save', exact: true }).last().click()
    await waitForMessage(page, 'AI settings updated.')
    await organization.refresh()
    assert.equal(organization.aiSystemPrompt, 'Flotte de voiliers de régate.')
    assert.equal(organization.aiModelOverride, model)

    await keyForm.getByRole('button', { name: 'Remove key' }).click()
    await waitForMessage(page, 'AI API key removed.')
    assert.lengthOf(
      await OrganizationAiKey.query().where('organizationId', user.organizationId!),
      0
    )
    await organization.refresh()
    assert.isNull(organization.aiProvider, 'le fournisseur choisi ne tient plus sans sa clé')
  })
})
