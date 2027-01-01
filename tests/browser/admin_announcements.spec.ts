import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import PlatformAnnouncement from '#models/platform_announcement'
import {
  clickAndConfirm,
  createPlatformAdmin,
  openAdminSection,
} from '#tests/browser/admin_helpers'
import { truncateDb } from '#tests/utils/db'

const input = (date: DateTime) => date.setZone('Europe/Paris').toFormat(`yyyy-MM-dd'T'HH:mm`)

test.group('E2E · Back-office : annonces plateforme (#1364)', (group) => {
  group.each.setup(() => truncateDb())

  test('créer une annonce, la voir en bandeau, la fermer, puis la supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    await browserContext.loginAs(await createPlatformAdmin())
    const page = await visit('/admin')
    await page.waitForLoadState('networkidle')
    const banner = page.getByTestId('announcement-banner')
    assert.equal(await banner.count(), 0)

    await openAdminSection(page, 'Announcements', '/admin/announcements')
    await page.getByRole('link', { name: 'New announcement' }).click()
    await page.waitForURL('**/admin/announcements/create')
    await page.getByLabel('Message in French').fill('Coupure dimanche.')
    await page.getByLabel('Message in English').fill('Outage on <b>Sunday</b>.')
    const now = DateTime.now()
    await page.getByLabel('Start', { exact: true }).fill(input(now.minus({ hours: 1 })))
    await page.getByLabel('End', { exact: true }).fill(input(now.plus({ days: 1 })))
    await page.getByTestId('admin-announcement-submit').click()
    await page.waitForURL('**/admin/announcements')

    // Le texte saisi reste du texte.
    await banner.getByText('Outage on <b>Sunday</b>.').waitFor()

    await page.getByTestId('announcement-dismiss').click()
    await banner.waitFor({ state: 'detached' })
    await page.reload()
    await page.waitForLoadState('networkidle')
    assert.equal(await banner.count(), 0)

    const { id } = await PlatformAnnouncement.firstOrFail()
    await clickAndConfirm(page, `Delete announcement ${id}`, 'Delete')
    await page.getByText('No announcement matches these filters.').waitFor()
    assert.lengthOf(await PlatformAnnouncement.all(), 0)
  })
})
