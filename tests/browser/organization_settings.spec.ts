import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import Organization from '#models/organization'
import OrganizationInvitation from '#models/organization_invitation'
import OrganizationMembership from '#models/organization_membership'
import { truncateDb } from '#tests/utils/db'
import { createMemberUser } from '#tests/functional/helpers'
import { createAdminUser } from '#tests/browser/helpers'
import {
  open,
  openMailbox,
  openSettingsSection,
  waitForMessage,
  type FakeMailbox,
} from '#tests/browser/account_helpers'

const GUEST = 'nina@example.com'

test.group('E2E · Organisation et membres', (group) => {
  let mailbox: FakeMailbox

  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mailbox = openMailbox()
    return () => mail.restore()
  })

  test("renommer l'organisation et changer sa devise", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'Organisation profile', '/settings/org')
    const form = page.locator('form').filter({ has: page.locator('select[name="currency"]') })
    assert.equal(await form.locator('select[name="currency"]').inputValue(), 'EUR')
    await form.locator('input[name="name"]').fill('Croisières du Ponant')
    await form.locator('select[name="currency"]').selectOption('GBP')
    await form.getByRole('button', { name: 'Save', exact: true }).click()
    await waitForMessage(page, 'Organisation updated.')

    const organization = await Organization.findOrFail(user.organizationId)
    assert.equal(organization.name, 'Croisières du Ponant')
    assert.equal(organization.currency, 'GBP')
  })

  test("inviter un mécanicien, puis annuler l'invitation", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'Members & access', '/settings/members')
    await page.getByRole('button', { name: 'Invite a member' }).click()
    await page.locator('input[name="email"]').fill(GUEST)
    await page.locator('select[name="role"]').selectOption({ label: 'Mechanic' })
    await page.getByRole('button', { name: 'Send invitation' }).click()

    const row = page.getByRole('row').filter({ hasText: GUEST })
    await row.waitFor()
    assert.include(await row.innerText(), 'Mechanic')
    const invitation = await OrganizationInvitation.findByOrFail('email', GUEST)
    assert.equal(invitation.role, 'mechanic')
    assert.equal(invitation.status, 'pending')
    assert.equal(invitation.organizationId, user.organizationId)
    assert.include(mailbox.linkFor(GUEST, '/invitations/accept'), 'token=')

    await row.getByRole('button', { name: 'Cancel' }).click()
    await row.waitFor({ state: 'detached' })
    await invitation.refresh()
    assert.equal(invitation.status, 'cancelled')
  })

  test("changer le rôle d'un membre après confirmation", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const member = await createMemberUser(user.organizationId!)
    const membership = await OrganizationMembership.findByOrFail('userId', member.id)
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await openSettingsSection(page, 'Members & access', '/settings/members')
    const row = page.getByRole('row').filter({ hasText: member.email })
    const role = row.getByRole('combobox')
    const dialog = page.getByRole('dialog')

    // Annuler ne change rien, et la liste revient au rôle réel.
    await role.selectOption({ label: 'Mechanic' })
    await dialog.getByRole('button', { name: 'Cancel' }).last().click()
    await dialog.waitFor({ state: 'detached' })
    assert.equal(await role.inputValue(), 'member')

    await role.selectOption({ label: 'Mechanic' })
    const changed = page.waitForResponse(
      (response) => response.request().method() === 'PUT' && response.url().includes('/members/')
    )
    await dialog.getByRole('button', { name: 'Confirm change' }).click()
    await changed
    await membership.refresh()
    assert.equal(membership.role, 'mechanic')
    await open(page, '/settings/me')
    await openSettingsSection(page, 'Members & access', '/settings/members')
    assert.equal(await role.inputValue(), 'mechanic')
  })

  test("retirer de l'équipe un membre qui travaille aussi ailleurs", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    // Le membre a une autre organisation active : son retrait d'ici ne le touche pas là-bas.
    const member = await createAdminUser()
    const membership = await OrganizationMembership.create({
      userId: member.id,
      organizationId: user.organizationId!,
      role: 'member',
    })
    await browserContext.loginAs(user)

    const page = await visit('/settings/members')
    await page.waitForLoadState('networkidle')
    const row = page.getByRole('row').filter({ hasText: member.email })
    await row.getByRole('button', { name: 'Remove' }).click()
    await row.waitFor({ state: 'detached' })
    await page.getByRole('row').filter({ hasText: user.email }).waitFor()

    assert.isNull(await OrganizationMembership.find(membership.id))
    const remaining = await OrganizationMembership.query().where('userId', member.id)
    assert.deepEqual(
      remaining.map((entry) => entry.organizationId),
      [member.organizationId]
    )
  })
})
