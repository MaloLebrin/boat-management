import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { createMechanicUser } from '#tests/functional/helpers'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { truncateDb } from '#tests/utils/db'

test.group('E2E · Tableau de bord mécanicien (#1272)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('voir ses tâches, puis élargir à toute la flotte', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const admin = await createAdminUser()
    const mechanic = await createMechanicUser(admin.organizationId!)
    const boat = await createBoatForUser(admin, { name: 'Atelier Un' })
    const overdue = { boatId: boat.id, organizationId: admin.organizationId! }
    await BoatMaintenanceTaskFactory.apply('overdue')
      .merge({ ...overdue, title: 'Ma vidange', assigneeId: mechanic.id })
      .create()
    await BoatMaintenanceTaskFactory.apply('overdue')
      .merge({ ...overdue, title: 'Carénage libre' })
      .create()
    await browserContext.loginAs(mechanic)

    const page = await visit('/dashboard')
    await page.waitForLoadState('networkidle')
    await page.getByRole('heading', { level: 1, name: 'My interventions' }).waitFor()
    await page.getByText('1 overdue intervention', { exact: true }).waitFor()
    assert.equal(await page.getByText('Carénage libre').count(), 0)

    await page.getByRole('button', { name: 'Whole fleet' }).click()
    await page.getByText('Carénage libre').waitFor()
    await page.getByText('2 overdue interventions', { exact: true }).waitFor()
    await page.getByText('Ma vidange').waitFor()
  })

  test("ouvrir une intervention en retard au planning et la reporter d'une semaine", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const admin = await createAdminUser()
    const mechanic = await createMechanicUser(admin.organizationId!)
    const boat = await createBoatForUser(admin, { name: 'Atelier Un' })
    const task = await BoatMaintenanceTaskFactory.apply('overdue')
      .merge({ boatId: boat.id, organizationId: admin.organizationId!, title: 'Vidange' })
      .create()
    await browserContext.loginAs(mechanic)

    const page = await visit('/dashboard')
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Open the Vidange intervention on Atelier Un' }).click()
    await page.waitForURL(`**/planning?task=${task.id}`)
    const card = page.getByTestId(`planning-task-card-${task.id}`)
    await card.getByRole('button', { name: 'Postpone' }).click()
    await page.getByRole('menuitem', { name: '+1 week' }).click()
    await card.getByText('Postponed once').waitFor()

    await task.refresh()
    assert.equal(task.postponedCount, 1)
    // Le report d'une tâche en retard part d'aujourd'hui, pas de l'ancienne échéance.
    assert.isAbove(task.dueAt!.toMillis(), DateTime.utc().plus({ days: 5 }).toMillis())

    await page.getByRole('link', { name: 'Dashboard', exact: true }).first().click()
    await page.waitForURL('**/dashboard')
    await page.getByText('No overdue interventions.').waitFor()
  })
})
