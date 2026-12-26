import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import Organization from '#models/organization'
import OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import User from '#models/user'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { createMemberUser } from '#tests/functional/helpers'
import { createAdminUser, createBoatForUser, DEFAULT_PASSWORD } from '#tests/browser/helpers'
import {
  clickAndConfirm,
  createPlatformAdmin,
  linkSentTo,
  openAdminSection,
  openSecondBrowser,
} from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

function quotaOverride(organizationId: number): Promise<{ tokens_per_month: number } | null> {
  return db
    .from('organization_ai_quota_overrides')
    .select('tokens_per_month')
    .where('organization_id', organizationId)
    .first()
}

test.group('E2E · Back-office : organisations (#1272)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => () => mail.restore())

  test('créer une organisation, puis son responsable y entre par le lien reçu', async ({
    browserContext,
    browser,
    visit,
    assert,
  }) => {
    const { messages } = mail.fake()
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    await openAdminSection(page, 'Organizations', '/admin/organizations')
    await page.getByRole('link', { name: 'New organization' }).click()
    await page.waitForURL('**/admin/organizations/create')

    await page.locator('#organizationName').fill('Voiles du Ponant')
    await page.locator('#organizationType').selectOption('rental')
    await page.locator('#fleetSize').selectOption('5-20')
    await page.locator('#email').fill('capitaine@ponant.example')
    await page.getByRole('button', { name: 'Create and send the invitation' }).click()
    await page.waitForURL(/\/admin\/organizations\/\d+$/)
    await page.getByRole('heading', { level: 1, name: 'Voiles du Ponant' }).waitFor()
    await page.getByText('No members.').waitFor()

    const organization = await Organization.findByOrFail('name', 'Voiles du Ponant')
    assert.equal(organization.type, 'rental')
    assert.equal(organization.fleetSize, '5-20')
    assert.include(page.url(), `/admin/organizations/${organization.id}`)
    const invitation = await OrganizationInvitation.findByOrFail('organizationId', organization.id)
    assert.equal(invitation.status, 'pending')

    // Le responsable a son propre navigateur : la session admin reste ouverte.
    const ownerContext = await openSecondBrowser(browser)
    const ownerPage = await ownerContext.visit(linkSentTo(messages, 'capitaine@ponant.example'))
    await ownerPage.waitForLoadState('networkidle')
    await ownerPage.locator('input[name="firstName"]').fill('Anne')
    await ownerPage.locator('input[name="lastName"]').fill('Ponant')
    await ownerPage.locator('input[name="password"]').fill(DEFAULT_PASSWORD)
    await ownerPage.locator('#acceptTerms').check()
    await ownerPage.getByRole('button', { name: 'Create my account and join' }).click()
    await ownerPage.waitForURL('**/dashboard')
    await ownerContext.close()

    const owner = await User.findByOrFail('email', 'capitaine@ponant.example')
    const membership = await OrganizationMembership.findByOrFail('userId', owner.id)
    assert.equal(membership.organizationId, organization.id)
    assert.equal(membership.role, 'admin')

    await page.reload()
    await page
      .getByTestId('admin-organization-members')
      .getByRole('link', { name: 'Anne Ponant' })
      .waitFor()
  })

  test('retrouver une organisation par la recherche et consulter sa fiche', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const customer = await createAdminUser('pro')
    await createBoatForUser(customer)
    const organization = await Organization.findOrFail(customer.organizationId!)
    await organization.merge({ name: 'Chantier Bleu' }).save()
    await OrganizationFactory.merge({ name: 'Port Rouge', plan: 'starter' }).create()
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin/organizations')
    await page.waitForLoadState('networkidle')
    const table = page.getByTestId('admin-organizations-table')
    assert.equal(await table.getByRole('link', { name: 'Port Rouge' }).count(), 1)

    await page.getByPlaceholder('Name or slug').fill('chantier')
    await table.getByRole('link', { name: 'Port Rouge' }).waitFor({ state: 'detached' })
    await table.getByRole('link', { name: 'Chantier Bleu' }).click()

    await page.waitForURL(`**/admin/organizations/${organization.id}`)
    await page.getByRole('heading', { level: 1, name: 'Chantier Bleu' }).waitFor()
    await page.getByTestId('admin-organization-members').getByText(customer.email).waitFor()
  })

  test('transférer la propriété à un membre', async ({ browserContext, visit, assert }) => {
    mail.fake()
    const customer = await createAdminUser('pro')
    const member = await createMemberUser(customer.organizationId!)
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit(`/admin/organizations/${customer.organizationId}`)
    await page.waitForLoadState('networkidle')
    await page
      .getByTestId('admin-organization-ownership')
      .locator('select')
      .selectOption(String(member.id))
    await clickAndConfirm(page, 'Transfer ownership', 'Transfer')
    await page.getByText('Ownership transferred: the member is now an admin').waitFor()
    await page.getByText('No member can receive ownership').waitFor()

    const membership = await OrganizationMembership.findByOrFail('userId', member.id)
    assert.equal(membership.role, 'admin')
  })

  test("relever le quota IA jusqu'à une date, puis retirer la surcharge", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const customer = await createAdminUser('pro')
    const organizationId = customer.organizationId!
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit(`/admin/organizations/${organizationId}`)
    await page.waitForLoadState('networkidle')
    const override = page.getByTestId('admin-ai-quota-override')
    assert.include(await override.innerText(), '—')

    await page.locator('input[name="tokensPerMonth"]').fill('40000000')
    await page
      .locator('input[name="expiresOn"]')
      .fill(DateTime.utc().plus({ days: 30 }).toISODate())
    await clickAndConfirm(page, 'Apply override', 'Apply')
    await override.getByText('40,000,000 tokens / month').waitFor()
    const saved = await quotaOverride(organizationId)
    assert.equal(Number(saved?.tokens_per_month), 40_000_000)

    await clickAndConfirm(page, 'Remove override', 'Remove')
    await override.getByText('—').waitFor()
    assert.isNull(await quotaOverride(organizationId))
  })
})
