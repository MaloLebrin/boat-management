import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { Page } from 'playwright'
import Notification from '#models/notification'
import NotificationPreference from '#models/notification_preference'
import type User from '#models/user'
import NotificationPreferenceService from '#services/notification_preference_service'
import { NotificationFactory } from '#database/factories/notification_factory'
import { createAdminUser, createBoatForUser } from '#tests/browser/helpers'
import { truncateDb } from '#tests/utils/db'

function notify(user: User, title: string, actionUrl: string | null = null) {
  return NotificationFactory.merge({
    userId: user.id,
    organizationId: user.organizationId!,
    title,
    actionUrl,
  }).create()
}

async function unreadTitles(user: User): Promise<string[]> {
  const rows = await Notification.query()
    .where('userId', user.id)
    .whereNull('readAt')
    .orderBy('title')
  return rows.map((row) => row.title)
}

/** Boutons « Mark as read » restants : un par notification non lue. */
function markReadButtons(page: Page) {
  return page.getByRole('button', { name: 'Mark as read', exact: true })
}

test.group('E2E · Notifications (#1272)', (group) => {
  group.each.setup(() => truncateDb())

  test('ouvrir une notification depuis la cloche la lit et mène à son écran', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const boat = await createBoatForUser(user, { name: 'Belle Étoile' })
    await notify(user, 'Entretien en retard', `/boats/${boat.id}`)
    await notify(user, 'Autre nouvelle')
    await browserContext.loginAs(user)

    const page = await visit('/settings/me')
    await page.waitForLoadState('networkidle')
    await page
      .getByRole('button', { name: 'Notifications', exact: true })
      .filter({ visible: true })
      .click()
    await page.getByRole('button', { name: /Entretien en retard/ }).click()
    await page.waitForURL(`**/boats/${boat.id}`)

    assert.deepEqual(await unreadTitles(user), ['Autre nouvelle'])
  })

  test('lire une notification, tout marquer lu, puis en supprimer une', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    const other = await createAdminUser()
    const first = await notify(user, 'Alpha')
    await notify(user, 'Bravo')
    await notify(user, 'Charlie')
    await notify(other, 'Chez le voisin')
    await browserContext.loginAs(user)

    const page = await visit('/notifications')
    await page.waitForLoadState('networkidle')
    assert.equal(await markReadButtons(page).count(), 3)

    await page.getByRole('button', { name: 'Alpha', exact: true }).click()
    await markReadButtons(page).nth(2).waitFor({ state: 'detached' })
    assert.deepEqual(await unreadTitles(user), ['Bravo', 'Charlie'])

    await page.getByRole('button', { name: 'Mark all as read' }).click()
    await markReadButtons(page).first().waitFor({ state: 'detached' })
    assert.deepEqual(await unreadTitles(user), [])
    assert.deepEqual(await unreadTitles(other), ['Chez le voisin'])

    const deleted = page.waitForResponse(
      (response) =>
        response.request().method() === 'DELETE' &&
        /\/notifications\/\d+$/.test(new URL(response.url()).pathname)
    )
    await page.getByRole('button', { name: 'Delete', exact: true }).first().click()
    const response = await deleted
    const id = Number(response.url().split('/').pop())
    await page.getByRole('button', { name: 'Delete', exact: true }).nth(2).waitFor({
      state: 'detached',
    })
    assert.isNull(await Notification.find(id))
    assert.lengthOf(await Notification.query().where('userId', first.userId), 2)
  })

  test("se désabonner d'une famille d'e-mails depuis le lien reçu", async ({ visit, assert }) => {
    const user = await createAdminUser()
    const preference = await NotificationPreference.create({
      userId: user.id,
      family: 'fleet',
      inApp: true,
      push: true,
      email: true,
    })
    const preferences = await app.container.make(NotificationPreferenceService)

    // Sans session : le lien vient d'une boîte de réception.
    const page = await visit(
      `/notifications/unsubscribe/${preferences.unsubscribeToken(user.id, 'fleet')}`
    )
    await page.waitForLoadState('networkidle')
    await page.getByText('You will no longer receive "Fleet & maintenance" emails.').waitFor()
    await preference.refresh()
    assert.isTrue(preference.email)

    await page.getByRole('button', { name: 'Unsubscribe', exact: true }).click()
    await page.getByTestId('unsubscribe-done').waitFor()
    await preference.refresh()
    assert.isFalse(preference.email)
    assert.isTrue(preference.inApp)
    assert.isTrue(preference.push)
  })

  test("couper les rappels d'échéance depuis l'e-mail : la case des réglages suit (#1317)", async ({
    visit,
    browserContext,
    assert,
  }) => {
    const user = await createAdminUser()
    const preferences = await app.container.make(NotificationPreferenceService)

    const page = await visit(
      `/notifications/unsubscribe/${preferences.unsubscribeToken(user.id, 'deadlines')}`
    )
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Unsubscribe', exact: true }).click()
    await page.getByTestId('unsubscribe-done').waitFor()
    await user.refresh()
    assert.isFalse(user.deadlineReminderEmail)
    assert.isTrue(user.lifecycleEmails)

    await browserContext.loginAs(user)
    await page.goto('/settings/notifications')
    await page.waitForLoadState('networkidle')
    assert.isFalse(await page.locator('#reminder-deadlines').isChecked())
    assert.isTrue(await page.locator('#lifecycle-emails').isChecked())
  })

  test("arrêter le résumé hebdomadaire depuis l'e-mail laisse le rapport mensuel", async ({
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await user.refresh()
    // `null` : jamais réglé, le défaut du rôle s'applique.
    assert.isNull(user.weeklyDigestEmail)
    const preferences = await app.container.make(NotificationPreferenceService)

    const page = await visit(
      `/reports/digest/unsubscribe/${preferences.fleetDigestUnsubscribeToken(user.id, 'weekly')}`
    )
    await page.waitForLoadState('networkidle')
    await page.getByText("Stop receiving your fleet's weekly digest?").waitFor()
    await page.getByRole('button', { name: 'Unsubscribe', exact: true }).click()
    await page.getByTestId('digest-unsubscribe-done').waitFor()

    await user.refresh()
    assert.isFalse(user.weeklyDigestEmail)
    assert.isNull(user.monthlyReportEmail)
  })
})
