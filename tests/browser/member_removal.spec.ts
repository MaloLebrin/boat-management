import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import OrganizationMembership from '#models/organization_membership'
import { createMemberUser } from '#tests/functional/helpers'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'

/**
 * Retrait d'un membre connecté (#1283) : il gardait l'accès, et la page des
 * membres lui rendait une adhésion `admin`.
 */
test.group('Browser | Retrait d’un membre', (group) => {
  group.each.setup(() => truncateDb())

  test('le membre retiré ne voit plus la flotte et ne revient pas dans l’équipe', async ({
    browser,
    browserContext,
    visit,
    assert,
  }) => {
    const admin = await createAdminUser()
    const member = await createMemberUser(admin.organizationId!)
    const boat = await createBoatForUser(admin, { name: 'Belle Étoile' })
    const memberContext = await browser.newContext()
    await memberContext.loginAs(member)
    const memberPage = await memberContext.newPage()
    await browserContext.loginAs(admin)

    const adminPage = await visit('/settings/members')
    const origin = new URL(adminPage.url()).origin
    const before = await memberPage.goto(`${origin}/boats/${boat.id}`)
    assert.equal(before?.status(), 200)
    await memberPage.getByRole('heading', { level: 1, name: 'Belle Étoile' }).waitFor()

    await adminPage.waitForLoadState('networkidle')
    const row = adminPage.getByRole('row').filter({ hasText: member.email })
    await row.getByRole('button', { name: 'Remove' }).click()
    await row.waitFor({ state: 'detached' })

    const after = await memberPage.goto(`${origin}/boats/${boat.id}`)
    assert.notEqual(after?.status(), 200)
    assert.equal(await memberPage.getByText('Belle Étoile').count(), 0)
    await memberPage.goto(`${origin}/settings/members`)

    await adminPage.reload()
    await adminPage.getByRole('row').filter({ hasText: admin.email }).waitFor()
    assert.equal(await row.count(), 0)
    assert.lengthOf(await OrganizationMembership.query().where('userId', member.id), 0)
    await memberContext.close()
  })
})
