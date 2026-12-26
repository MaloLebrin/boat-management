import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import type Boat from '#models/boat'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import Notification from '#models/notification'
import type User from '#models/user'
import { BoatBudgetEntryFactory } from '#database/factories/boat_budget_entry_factory'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { createBoatOwnerUser } from '#tests/functional/helpers'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { openSecondBrowser } from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

/** Un gestionnaire, et un propriétaire rattaché à l'un de ses deux bateaux. */
async function ownedBoat(): Promise<{ manager: User; owner: User; boat: Boat }> {
  const manager = await createAdminUser()
  const boat = await createBoatForUser(manager, { name: 'Belle Étoile' })
  await createBoatForUser(manager, { name: 'Bateau du Voisin' })
  const owner = await createBoatOwnerUser(manager.organizationId!)
  await boat.related('owners').attach([owner.id])
  return { manager, owner, boat }
}

function createQuote(boat: Boat, title: string): Promise<BoatMaintenanceTask> {
  return BoatMaintenanceTaskFactory.merge({
    boatId: boat.id,
    organizationId: boat.organizationId,
    title,
    dueAt: null,
    estimatedCost: '1200.00',
    ownerApprovalStatus: 'pending',
  }).create()
}

test.group('E2E · Portail propriétaire (#1272)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('envoyer une demande depuis son bateau, que le gestionnaire retrouve au planning', async ({
    browserContext,
    browser,
    visit,
    assert,
  }) => {
    const { manager, owner, boat } = await ownedBoat()
    await browserContext.loginAs(owner)

    // Le tableau de bord n'est pas le sien : il atterrit sur ses bateaux.
    const page = await visit('/dashboard')
    await page.waitForURL('**/owner/boats')
    await page.waitForLoadState('networkidle')
    assert.equal(await page.getByText('Bateau du Voisin').count(), 0)
    await page.getByRole('link', { name: /Belle Étoile/ }).click()
    await page.waitForURL(`**/owner/boats/${boat.id}`)

    await page.getByRole('button', { name: /^Requests/ }).click()
    await page.getByText('No request yet').waitFor()
    await page.locator('input[name="title"]').fill('Vérifier le guindeau')
    await page.locator('textarea[name="description"]').fill('Il force à la remontée.')
    await page.getByRole('button', { name: 'Send request' }).click()
    const row = page.getByTestId('owner-request-row')
    await row.getByText('Vérifier le guindeau').waitFor()
    await row.getByText('Received', { exact: true }).waitFor()

    const task = await BoatMaintenanceTask.findByOrFail('boatId', boat.id)
    assert.equal(task.title, 'Vérifier le guindeau')
    assert.equal(task.notes, 'Il force à la remontée.')
    assert.equal(task.requestedByOwnerId, owner.id)
    const notified = await Notification.query().where('userId', manager.id)
    assert.deepEqual(
      notified.map((notification) => notification.type),
      ['owner.request_created']
    )

    const managerContext = await openSecondBrowser(browser)
    await managerContext.loginAs(manager)
    const planning = await managerContext.visit('/planning')
    await planning
      .getByTestId(`planning-task-card-${task.id}`)
      .getByText('Vérifier le guindeau')
      .waitFor()
    await managerContext.close()
  })

  test('accepter un devis et en refuser un autre', async ({ browserContext, visit, assert }) => {
    const { owner, boat } = await ownedBoat()
    const accepted = await createQuote(boat, 'Changer les batteries')
    const refused = await createQuote(boat, 'Refaire la sellerie')
    await browserContext.loginAs(owner)

    const page = await visit(`/owner/boats/${boat.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: /^Requests/ }).click()
    const row = (title: string) => page.getByTestId('owner-request-row').filter({ hasText: title })

    await row('Changer les batteries').getByText('Awaiting your approval').waitFor()
    await row('Changer les batteries').getByRole('button', { name: 'Approve quote' }).click()
    await row('Changer les batteries').getByText('Approved', { exact: true }).waitFor()
    await accepted.refresh()
    await refused.refresh()
    assert.equal(accepted.ownerApprovalStatus, 'approved')
    assert.equal(accepted.ownerApprovalDecidedBy, owner.id)
    // La décision ne touche que le devis cliqué.
    assert.equal(refused.ownerApprovalStatus, 'pending')

    await row('Refaire la sellerie').getByRole('button', { name: 'Reject' }).click()
    await row('Refaire la sellerie').getByText('Rejected', { exact: true }).waitFor()
    await refused.refresh()
    assert.equal(refused.ownerApprovalStatus, 'rejected')
    assert.equal(await page.getByRole('button', { name: 'Approve quote' }).count(), 0)
  })

  test('lire les dépenses que le gestionnaire a partagées, et elles seules', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { owner, boat } = await ownedBoat()
    const expense = { boatId: boat.id, date: DateTime.utc().minus({ days: 40 }) }
    await BoatBudgetEntryFactory.merge({
      ...expense,
      label: 'Antifouling',
      amount: '250.00',
      visibleToOwner: true,
    }).create()
    await BoatBudgetEntryFactory.merge({
      ...expense,
      label: 'Marge interne',
      amount: '999.00',
      visibleToOwner: false,
    }).create()
    await browserContext.loginAs(owner)

    const page = await visit(`/owner/boats/${boat.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: /^Expenses/ }).click()
    await page.getByText('Antifouling').waitFor()
    assert.match(await page.getByTestId('owner-expenses-total').innerText(), /250\.00/)
    assert.equal(await page.getByText('Marge interne').count(), 0)
  })
})
