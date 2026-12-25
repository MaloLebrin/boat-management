import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import BoatIncident from '#models/boat_incident'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import Media from '#models/media'
import { BoatIncidentFactory } from '#database/factories/boat_incident_factory'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import {
  acceptNextConfirm,
  mainButton,
  PNG_1PX,
  stubCloudinaryImages,
  submitDialog,
} from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Incidents', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => restoreCloudinary())

  test('déclarer un incident avec photo puis le clôturer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const cloud = swapFakeCloudinary()
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=incidents`)
    await stubCloudinaryImages(page)
    await page.waitForLoadState('networkidle')
    await mainButton(page, '+ Report an incident').first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Date of incident').fill('2026-03-10T10:00')
    await dialog.locator('[name="type"]').selectOption('collision')
    await dialog.getByLabel('Location (optional)').fill('Quiberon')
    await dialog.locator('[name="description"]').fill('Hit the quay while berthing')
    await dialog
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: 'hull.png', mimeType: 'image/png', buffer: PNG_1PX })
    await submitDialog(page, 'Save')

    await page.waitForURL(/\/incidents\/\d+$/)
    await page.getByRole('heading', { level: 1, name: 'Collision' }).waitFor()
    await page.getByText('Hit the quay while berthing').waitFor()
    await page.getByRole('main').getByRole('img', { name: 'photo' }).waitFor()
    const incident = await BoatIncident.findByOrFail('boatId', boat.id)
    assert.equal(incident.type, 'collision')
    assert.equal(incident.status, 'open')
    assert.equal(incident.location, 'Quiberon')
    const photos = await Media.query()
      .where('entityType', 'boat_incident')
      .where('entityId', incident.id)
    assert.lengthOf(photos, 1)
    assert.lengthOf(cloud.uploaded, 1)

    await mainButton(page, 'Edit').click()
    await dialog.locator('[name="status"]').selectOption('closed')
    await submitDialog(page, 'Save')
    await page.getByRole('main').getByText('Closed', { exact: true }).first().waitFor()
    await incident.refresh()
    assert.equal(incident.status, 'closed')
    assert.isNotNull(incident.closedAt)
  })

  test('tirer une tâche d’un incident, puis supprimer l’incident', async ({
    browserContext,
    visit,
    assert,
  }) => {
    swapFakeCloudinary()
    const user = await createAdminUser()
    const boat = await createBoatForUser(user)
    const incident = await BoatIncidentFactory.merge({
      boatId: boat.id,
      organizationId: user.organizationId!,
      type: 'flooding',
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}?tab=incidents`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('main').getByRole('link', { name: 'Flooding' }).click()
    // « Create a task » existe aussi sur la carte de l'onglet : on attend la fiche.
    await page.getByRole('heading', { level: 1, name: 'Flooding' }).waitFor()
    await mainButton(page, 'Create a task').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Title').fill('Replace the leaking seacock')
    await submitDialog(page, 'Create task')

    await page.getByRole('main').getByText('Replace the leaking seacock').waitFor()
    const task = await BoatMaintenanceTask.findByOrFail('title', 'Replace the leaking seacock')
    assert.equal(task.boatIncidentId, incident.id)

    acceptNextConfirm(page)
    await mainButton(page, 'Delete').first().click()
    await page.waitForURL((url) => !url.pathname.includes('/incidents/'))
    assert.isNull(await BoatIncident.find(incident.id))
    // La tâche survit à l'incident dont elle est issue.
    await task.refresh()
    assert.isNull(task.boatIncidentId)
  })
})
