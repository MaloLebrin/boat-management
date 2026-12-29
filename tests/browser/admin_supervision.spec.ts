import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import ContactMessage from '#models/contact_message'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SimulatorLeadFactory } from '#database/factories/simulator_lead_factory'
import { SubscriptionFactory } from '#database/factories/subscription_factory'
import { UserFactory } from '#database/factories/user_factory'
import { QUEUE_PRIORITY_SCORE_MULTIPLIER } from '#shared/helpers/queue_health'
import { createPlatformAdmin, openAdminSection, selectOffering } from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

function createMessage(firstName: string): Promise<ContactMessage> {
  return ContactMessage.create({
    subject: 'demo',
    firstName,
    lastName: 'Lovelace',
    email: `${firstName.toLowerCase()}@example.com`,
    message: 'Une démo pour douze bateaux.',
    locale: 'fr',
    status: 'new',
  })
}

async function insertFailedJob(id: string, queue: string, name: string, error: string) {
  const now = Date.now()
  await db.table('queue_jobs').insert({
    id,
    queue,
    status: 'failed',
    data: JSON.stringify({ id, name, payload: {}, attempts: 3 }),
    score: 5 * QUEUE_PRIORITY_SCORE_MULTIPLIER + now,
    finished_at: now,
    error,
  })
}

test.group('E2E · Back-office : messages, abonnements, jobs et journal (#1272)', (group) => {
  group.each.setup(() => truncateDb())

  test('traiter un message de contact, puis le retrouver au journal', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const message = await createMessage('Ada')
    const admin = await createPlatformAdmin()
    await browserContext.loginAs(admin)

    const page = await visit('/admin/actions')
    await page.waitForLoadState('networkidle')
    await page.getByText('No action matches these filters.').waitFor()

    await openAdminSection(page, 'Messages', '/admin/contact-messages')
    await page.getByRole('link', { name: 'Ada Lovelace' }).click()
    await page.waitForURL(`**/admin/contact-messages/${message.id}`)
    const status = page.getByTestId('admin-contact-message-status')
    await status.getByText('To handle', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Mark as handled' }).click()
    await status.getByText('Handled', { exact: true }).waitFor()
    await message.refresh()
    assert.equal(message.status, 'handled')
    assert.equal(message.handledBy, admin.id)

    await openAdminSection(page, 'Log', '/admin/actions')
    const row = page.getByRole('row').filter({ hasText: 'Contact message handled' })
    await row.getByText('To handle → Handled').waitFor()
    await row.getByRole('link', { name: admin.email }).waitFor()
    assert.equal(await page.getByTestId('admin-actions-table').locator('tbody tr').count(), 1)
  })

  test('archiver un message le sort de la liste par défaut', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const archived = await createMessage('Ada')
    await createMessage('Grace')
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit(`/admin/contact-messages/${archived.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Archive', exact: true }).click()
    await page.getByTestId('admin-contact-message-status').getByText('Archived').waitFor()
    await archived.refresh()
    assert.equal(archived.status, 'archived')

    await page.getByRole('link', { name: 'All messages' }).click()
    await page.getByRole('link', { name: 'Grace Lovelace' }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Ada Lovelace' }).count(), 0)
    await selectOffering(page, 'archived').selectOption('archived')
    await page.getByRole('link', { name: 'Ada Lovelace' }).waitFor()
    await page.getByRole('link', { name: 'Grace Lovelace' }).waitFor({ state: 'detached' })
  })

  test("filtrer les abonnements en retard et ouvrir l'organisation concernée", async ({
    browserContext,
    visit,
    assert,
  }) => {
    const late = await OrganizationFactory.merge({ name: 'Retard SARL', plan: 'pro' }).create()
    const healthy = await OrganizationFactory.merge({ name: 'Ponctuel SA', plan: 'pro' }).create()
    await SubscriptionFactory.merge({
      organizationId: late.id,
      planTier: 'pro',
      status: 'past_due',
    }).create()
    await SubscriptionFactory.merge({
      organizationId: healthy.id,
      planTier: 'pro',
      status: 'active',
    }).create()
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    await openAdminSection(page, 'Subscriptions', '/admin/subscriptions')
    const table = page.getByTestId('admin-subscriptions-table')
    await table.getByRole('link', { name: 'Ponctuel SA' }).waitFor()

    await selectOffering(page, 'past_due').selectOption('past_due')
    await table.getByRole('link', { name: 'Ponctuel SA' }).waitFor({ state: 'detached' })
    assert.equal(await table.locator('tbody tr').count(), 1)
    await table.getByRole('link', { name: 'Retard SARL' }).click()
    await page.waitForURL(`**/admin/organizations/${late.id}`)
    await page.getByRole('heading', { level: 1, name: 'Retard SARL' }).waitFor()
  })

  test("isoler les jobs en échec d'une file pour en lire l'erreur", async ({
    browserContext,
    visit,
    assert,
  }) => {
    await insertFailedJob('job-mail', 'emails', 'SendEmail', 'SMTP indisponible')
    await insertFailedJob('job-export', 'default', 'BuildDataExport', 'Archive incomplète')
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    await openAdminSection(page, 'Jobs', '/admin/jobs')
    const table = page.getByTestId('admin-failed-jobs-table')
    await table.getByText('Archive incomplète').waitFor()

    await selectOffering(page, 'emails').selectOption('emails')
    await table.getByText('Archive incomplète').waitFor({ state: 'detached' })
    await table.getByText('SMTP indisponible').waitFor()
    assert.equal(await table.locator('tbody tr').count(), 1)
  })

  test("filtrer les leads du simulateur et ouvrir le compte d'un lead converti", async ({
    browserContext,
    visit,
    assert,
  }) => {
    await SimulatorLeadFactory.merge({
      email: 'converti@example.com',
      createdAt: DateTime.now().minus({ days: 5 }),
    }).create()
    await SimulatorLeadFactory.merge({ email: 'prospect@example.com' }).create()
    const account = await UserFactory.merge({ email: 'converti@example.com' }).create()
    await browserContext.loginAs(await createPlatformAdmin())

    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    await openAdminSection(page, 'Simulator leads', '/admin/simulator-leads')
    const table = page.getByTestId('admin-simulator-leads-table')
    await table.getByText('prospect@example.com').waitFor()

    await page.getByLabel('Conversion').selectOption('converted')
    await table.getByText('prospect@example.com').waitFor({ state: 'detached' })
    assert.equal(await table.locator('tbody tr').count(), 1)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'Export as CSV' }).click(),
    ])
    assert.match(download.suggestedFilename(), /^simulator-leads_.+\.csv$/)

    await table.getByRole('link', { name: 'View account' }).click()
    await page.waitForURL(`**/admin/users/${account.id}`)
  })
})
