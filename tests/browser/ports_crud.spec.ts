import { test } from '@japa/runner'
import { truncateDb } from '#tests/utils/db'
import Pontoon from '#models/pontoon'
import Port from '#models/port'
import { createEnterpriseAdminUser } from '#tests/browser/helpers'
import { mainButton } from '#tests/browser/fleet_tech_helpers'

test.group('E2E · Ports', (group) => {
  group.each.setup(() => truncateDb())

  test('créer un port, le modifier puis le supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createEnterpriseAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/ports/new')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Port name').fill('Port Haliguen')
    await page.getByLabel('City', { exact: true }).fill('Quiberon')
    await page.getByLabel('Country').selectOption({ label: 'France' })
    await mainButton(page, 'Save').click()

    await page.waitForURL(/\/ports\/\d+$/)
    await page.getByRole('heading', { level: 1, name: 'Port Haliguen' }).waitFor()
    await page.getByText('Quiberon, France').waitFor()
    const port = await Port.findByOrFail('organizationId', user.organizationId!)
    assert.equal(port.name, 'Port Haliguen')
    assert.equal(port.country, 'FR')

    await page.getByRole('main').getByRole('link', { name: 'Edit', exact: true }).click()
    await page.waitForURL(`**/ports/${port.id}/edit`)
    await page.getByLabel('Port name').fill('Port Haliguen Sud')
    await mainButton(page, 'Save').click()
    await page.waitForURL(new RegExp(`/ports/${port.id}$`))
    await page.getByRole('heading', { level: 1, name: 'Port Haliguen Sud' }).waitFor()
    await port.refresh()
    assert.equal(port.name, 'Port Haliguen Sud')
    assert.equal(port.country, 'FR')

    await mainButton(page, 'Delete').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
    await page.waitForURL('**/ports')
    assert.isNull(await Port.find(port.id))
  })

  test('ajouter un ponton depuis la fiche du port', async ({ browserContext, visit, assert }) => {
    const user = await createEnterpriseAdminUser()
    const port = await Port.create({ organizationId: user.organizationId!, name: 'Le Palais' })
    await browserContext.loginAs(user)

    const page = await visit('/ports')
    await page.waitForLoadState('networkidle')
    await page
      .getByRole('main')
      .getByRole('link', { name: /Le Palais/ })
      .first()
      .click()
    await page.waitForURL(`**/ports/${port.id}`)
    await page.getByText('No pontoon yet.').waitFor()
    await mainButton(page, 'Add pontoon').click()
    await page.locator('[name="name"]').first().fill('Pontoon A')
    await page.locator('[name="name"]').first().press('Enter')
    await page.getByRole('main').getByText('Pontoon A').first().waitFor()
    const pontoon = await Pontoon.findByOrFail('portId', port.id)
    assert.equal(pontoon.name, 'Pontoon A')
  })
})
