import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { truncateDb } from '#tests/utils/db'
import Notification from '#models/notification'
import NotificationPreference from '#models/notification_preference'
import OrganizationMembership from '#models/organization_membership'
import type Subscription from '#models/subscription'
import type User from '#models/user'
import EmailQueueService from '#services/email_queue_service'
import FreePeriodReminderService from '#services/free_period_reminder_service'
import SendFreePeriodReminders from '#jobs/send_free_period_reminders'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import { seedActiveSubscription } from '#tests/functional/helpers'
import type { FreePeriodEndingEmailParams } from '#shared/types/email'
import type { OrgRole } from '#shared/types/organization'

/**
 * Rappel J-7 de la fin d'une période offerte sans moyen de paiement (#1144) :
 * qui le reçoit (les rôles `subscription.manage`), une seule fois par période,
 * et dans le respect des préférences de notification (#888).
 */
interface CapturedEmails {
  freePeriod: FreePeriodEndingEmailParams[]
  notifications: Array<{ to: string; title: string }>
}

function swapEmails(): CapturedEmails {
  const captured: CapturedEmails = { freePeriod: [], notifications: [] }
  app.container.swap(
    EmailQueueService,
    () =>
      ({
        sendFreePeriodEnding: async (params: FreePeriodEndingEmailParams) => {
          captured.freePeriod.push(params)
        },
        sendNotification: async (params: { to: string; title: string }) => {
          captured.notifications.push({ to: params.to, title: params.title })
        },
      }) as unknown as EmailQueueService
  )
  return captured
}

async function memberOf(organizationId: number, role: OrgRole, locale = 'fr'): Promise<User> {
  const user = await UserFactory.merge({ organizationId, locale }).create()
  await OrganizationMembership.create({ userId: user.id, organizationId, role })
  return user
}

const NOW = DateTime.fromISO('2031-03-01T08:00:00.000Z', { zone: 'utc' })

async function seedFreePeriod(overrides: Partial<Subscription> = {}) {
  const org = await OrganizationFactory.merge({ plan: 'pro', name: 'Voiles du Large' }).create()
  const admin = await memberOf(org.id, 'admin')
  const member = await memberOf(org.id, 'member')
  const sub = await seedActiveSubscription(org.id, {
    stripeSubscriptionId: `sub_free_${org.id}`,
    discountCouponId: 'coupon_free',
    discountPercentOff: 100,
    discountDuration: 'repeating',
    discountDurationInMonths: 3,
    discountEnd: NOW.plus({ days: 7 }),
    hasPaymentMethod: false,
    ...overrides,
  })
  return { org, admin, member, sub }
}

async function run(now = NOW) {
  const service = await app.container.make(FreePeriodReminderService)
  return service.runDaily(now)
}

test.group('Free period reminder — J-7 (functional)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => app.container.restore(EmailQueueService))

  test('billing managers get an in-app notification and the dedicated email', async ({
    assert,
  }) => {
    const emails = swapEmails()
    const { admin, member, sub } = await seedFreePeriod()

    const result = await run()

    assert.deepEqual(result, { candidates: 1, reminded: 1 })
    const notifications = await Notification.query().where('type', 'plan.free_period_ending')
    assert.lengthOf(notifications, 1)
    assert.equal(notifications[0].userId, admin.id)
    assert.isTrue(notifications[0].inApp)
    assert.equal(notifications[0].severity, 'warning')
    assert.equal(notifications[0].actionUrl, '/settings/billing')
    assert.include(notifications[0].title, '8 mars 2031')

    assert.lengthOf(emails.freePeriod, 1)
    assert.equal(emails.freePeriod[0].to, admin.email)
    assert.equal(emails.freePeriod[0].orgName, 'Voiles du Large')
    assert.equal(Date.parse(emails.freePeriod[0].endsAt), sub.discountEnd!.toMillis())
    assert.notInclude(
      emails.freePeriod.map((e) => e.to),
      member.email
    )

    await sub.refresh()
    assert.equal(sub.freePeriodRemindedFor?.toMillis(), sub.discountEnd?.toMillis())
  })

  test('the job runs the reminder', async ({ assert }) => {
    swapEmails()
    // Fenêtre relative à l'heure réelle : le job n'a pas d'horloge injectée.
    await seedFreePeriod({ discountEnd: DateTime.now().plus({ days: 6 }) })

    const job = await app.container.make(SendFreePeriodReminders)
    await job.execute()

    assert.lengthOf(await Notification.query().where('type', 'plan.free_period_ending'), 1)
  })

  test('sent once per free period: a second run sends nothing', async ({ assert }) => {
    const emails = swapEmails()
    await seedFreePeriod()

    await run()
    const second = await run(NOW.plus({ days: 1 }))

    assert.deepEqual(second, { candidates: 0, reminded: 0 })
    assert.lengthOf(emails.freePeriod, 1)
    assert.lengthOf(await Notification.query().where('type', 'plan.free_period_ending'), 1)
  })

  test('a new free period (another end date) reminds again', async ({ assert }) => {
    const emails = swapEmails()
    const { sub } = await seedFreePeriod()
    await run()

    sub.discountEnd = NOW.plus({ months: 3 })
    await sub.save()
    await run(NOW.plus({ months: 3 }).minus({ days: 5 }))

    assert.lengthOf(emails.freePeriod, 2)
  })

  test('out of scope: card on file, too early, partial discount, cancel scheduled, past_due', async ({
    assert,
  }) => {
    const emails = swapEmails()
    await seedFreePeriod({ hasPaymentMethod: true })
    await seedFreePeriod({ discountEnd: NOW.plus({ days: 8 }) })
    await seedFreePeriod({ discountPercentOff: 50 })
    await seedFreePeriod({ cancelAtPeriodEnd: true })
    await seedFreePeriod({ status: 'past_due' })
    await seedFreePeriod({ discountEnd: NOW.minus({ hours: 1 }) })

    const result = await run()

    assert.deepEqual(result, { candidates: 0, reminded: 0 })
    assert.lengthOf(emails.freePeriod, 0)
    assert.lengthOf(await Notification.query().where('type', 'plan.free_period_ending'), 0)
  })

  test('in-app turned off for billing: the notification is not shown, the email still goes', async ({
    assert,
  }) => {
    const emails = swapEmails()
    const { admin } = await seedFreePeriod()
    await NotificationPreference.create({
      userId: admin.id,
      family: 'billing',
      inApp: false,
      push: false,
      email: false,
    })

    await run()

    const notification = await Notification.query()
      .where('type', 'plan.free_period_ending')
      .firstOrFail()
    assert.isFalse(notification.inApp)
    assert.lengthOf(emails.freePeriod, 1)
  })

  test('billing emails opted in: one email, the notification one, not two', async ({ assert }) => {
    const emails = swapEmails()
    const { admin } = await seedFreePeriod()
    await NotificationPreference.create({
      userId: admin.id,
      family: 'billing',
      inApp: true,
      push: false,
      email: true,
    })

    await run()

    assert.lengthOf(emails.freePeriod, 0)
    assert.lengthOf(emails.notifications, 1)
    assert.equal(emails.notifications[0].to, admin.email)
  })

  test('the email and the notification follow the recipient locale', async ({ assert }) => {
    const emails = swapEmails()
    const { org } = await seedFreePeriod()
    const englishAdmin = await memberOf(org.id, 'admin', 'en')

    await run()

    const notification = await Notification.query()
      .where('userId', englishAdmin.id)
      .where('type', 'plan.free_period_ending')
      .firstOrFail()
    assert.include(notification.title, 'March 8, 2031')
    assert.lengthOf(emails.freePeriod, 2)
    assert.equal(emails.freePeriod.find((e) => e.to === englishAdmin.email)?.locale, 'en')
  })
})
