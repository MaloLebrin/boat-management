import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import Notification from '#models/notification'
import type Organization from '#models/organization'
import type User from '#models/user'
import { BrandingService } from '#services/branding_service'
import { renderInvitation } from '#services/email/account_email_templates'
import { renderReminderOverdueTasks } from '#services/email/reminder_email_templates'
import EmailQueueService from '#services/email_queue_service'
import NotificationDispatcherService from '#services/notification_dispatcher_service'
import type { BrandingEmailParams } from '#shared/types/branding'

const branding: BrandingEmailParams = {
  appName: 'Ponant Manager',
  primaryColor: '#0a7d5c',
  logoUrl: null,
}

/** Texte lu par le destinataire : balises retirées, espaces repliés comme au rendu. */
function visibleText(html: string): string {
  return html
    .replace(/<head>[\s\S]*<\/head>/, '')
    .replace(/<\/?strong>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}

function invitation(overrides: Partial<Parameters<typeof renderInvitation>[0]> = {}) {
  return renderInvitation({
    to: 'bob@example.com',
    organizationId: 42,
    inviterName: 'Alice',
    orgName: 'Marina Nord',
    acceptUrl: 'https://app.test/invitations/xyz',
    branding,
    ...overrides,
  })
}

test.group("E-mail d'invitation — marque blanche (#1285)", () => {
  test('carries the brand of the organization, in the layout and in the sentence', async ({
    assert,
  }) => {
    const { html, text } = await invitation()

    assert.include(html, '<title>Ponant Manager</title>')
    assert.include(html, 'background-color:#0a7d5c')
    const visible = visibleText(html)
    assert.include(visible, 'Alice has invited you to join Marina Nord on Ponant Manager.')
    assert.include(visible, 'Alice vous invite à rejoindre Marina Nord sur Ponant Manager.')
    assert.notInclude(html, 'FleetAi')
    assert.include(text, 'to join Marina Nord on Ponant Manager.')
    assert.notInclude(text, 'FleetAi')
  })

  for (const inviterName of ['Alice', null]) {
    test(`stays FleetAi without white label, with its spaces (inviter: ${inviterName})`, async ({
      assert,
    }) => {
      const { html } = await invitation({ branding: null, inviterName })
      const visible = visibleText(html)
      assert.include(visible, 'to join Marina Nord on FleetAi.')
      assert.include(visible, 'à rejoindre Marina Nord sur FleetAi.')
    })
  }

  test('a white-label organization without a custom name stays FleetAi', async ({ assert }) => {
    const { html } = await invitation({ branding: { ...branding, appName: null } })
    assert.include(visibleText(html), 'on FleetAi.')
    assert.include(html, 'background-color:#0a7d5c')
  })

  test('escapes the custom name', async ({ assert }) => {
    const { html } = await invitation({
      branding: { ...branding, appName: '<script>alert(1)</script>' },
    })
    assert.notInclude(html, '<script>')
    assert.include(html, '&lt;script&gt;')
  })

  test('the back-office invitation of an owner is sent by FleetAi', async ({ assert }) => {
    const { html } = await invitation({ locale: 'fr', inviterName: 'FleetAi' })
    assert.include(html, '<title>FleetAi</title>')
    assert.notInclude(html, 'Ponant Manager')
  })
})

test('a reminder signs its subject with the custom name', async ({ assert }) => {
  const params = {
    to: 'alice@example.com',
    name: 'Alice',
    tasks: [],
    unsubscribeUrl: 'https://app.test/unsubscribe/abc',
  }
  const branded = await renderReminderOverdueTasks({ ...params, branding })
  assert.include(branded.subject, 'en retard / Overdue maintenance tasks — Ponant Manager')
  assert.notInclude(branded.subject, 'FleetAi')
  assert.include(branded.html, '<title>Ponant Manager</title>')

  const plain = await renderReminderOverdueTasks({ ...params, branding: null })
  assert.include(plain.subject, 'en retard / Overdue maintenance tasks — FleetAi')
})

test.group('E-mails de notification — marque de la bonne organisation (#1285)', (group) => {
  // La suite partage une seule transaction : on ne lit que ses propres envois.
  let emails: { to: string; branding: BrandingEmailParams | null }[] = []
  const sentTo = (user: User) =>
    emails.filter((email) => email.to === user.email).map((email) => email.branding)

  group.each.setup(() => {
    emails = []
    const capture = async (email: (typeof emails)[number]) => {
      emails.push(email)
    }
    app.container.swap(
      EmailQueueService,
      () =>
        ({
          sendNotification: capture,
          sendNotificationDigest: capture,
        }) as unknown as EmailQueueService
    )
    return () => app.container.restore(EmailQueueService)
  })

  const organization = (appName: string, plan: Organization['plan'] = 'enterprise') =>
    OrganizationFactory.merge({ appName, plan }).create()

  function notify(user: User, org: Organization, type = 'maintenance.overdue', digest = false) {
    return Notification.create({
      userId: user.id,
      organizationId: org.id,
      type,
      severity: 'info',
      title: 'Vidange',
      inApp: true,
      emailDigestPending: digest,
    })
  }

  async function sendNow(notification: Notification) {
    const dispatcher = await app.container.make(NotificationDispatcherService)
    const recipient = await dispatcher.recipient(notification.userId)
    await dispatcher.email(notification, recipient!)
  }

  async function sendDigest() {
    const dispatcher = await app.container.make(NotificationDispatcherService)
    await dispatcher.sendDigests(DateTime.fromISO('2026-10-02T08:00', { zone: 'Europe/Paris' }))
  }

  test('uses the notified organization, not the active one of the recipient', async ({
    assert,
  }) => {
    const active = await organization('Active')
    const concerned = await organization('Concernée')
    const user = await UserFactory.merge({ organizationId: active.id }).create()

    await sendNow(await notify(user, concerned))

    const sent = sentTo(user)
    assert.lengthOf(sent, 1)
    assert.equal(sent[0]?.appName, 'Concernée')
  })

  test('follows the plan rule', async ({ assert }) => {
    const org = await organization('Ponant Manager', 'pro')
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    await sendNow(await notify(user, org))

    assert.deepEqual(sentTo(user), [null])
  })

  test('a subscription notification stays FleetAi, a client invoice does not', async ({
    assert,
  }) => {
    const org = await organization('Ponant Manager')
    const user = await UserFactory.merge({ organizationId: org.id }).create()

    await sendNow(await notify(user, org, 'quota.storage'))
    await sendNow(await notify(user, org, 'invoice.paid'))

    const sent = sentTo(user)
    assert.isNull(sent[0])
    assert.equal(sent[1]?.appName, 'Ponant Manager')
  })

  test('a digest carries the brand only when it covers a single organization', async ({
    assert,
  }) => {
    const first = await organization('Première')
    const second = await organization('Seconde')
    const user = await UserFactory.merge({
      organizationId: first.id,
      notificationTimezone: 'Europe/Paris',
    }).create()

    await notify(user, second, 'maintenance.overdue', true)
    await sendDigest()
    await notify(user, first, 'maintenance.overdue', true)
    await notify(user, second, 'maintenance.overdue', true)
    await sendDigest()

    const sent = sentTo(user)
    assert.lengthOf(sent, 2)
    assert.equal(sent[0]?.appName, 'Seconde')
    assert.isNull(sent[1])
  })
})

test('toEmailParams: only a white-label plan opens the brand', async ({ assert }) => {
  const service = await app.container.make(BrandingService)
  const org = await OrganizationFactory.merge({ appName: 'Ponant', plan: 'pro' }).make()
  assert.isNull(service.toEmailParams(org))
  org.plan = 'enterprise'
  assert.equal(service.toEmailParams(org)?.appName, 'Ponant')
})
