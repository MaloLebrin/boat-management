import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import BoatDocument from '#models/boat_document'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import CrewCertification from '#models/crew_certification'
import OrganizationMembership from '#models/organization_membership'
import Port from '#models/port'
import type User from '#models/user'
import EmailQueueService from '#services/email_queue_service'
import NotificationPreferenceService from '#services/notification_preference_service'
import ReminderEmailService from '#services/reminder_email_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'

/**
 * Désinscription des rappels par e-mail (#1317) : chaque campagne respecte le
 * réglage qui la concerne, et porte le lien qui la coupe.
 */

type ReminderSetting = 'deadlineReminderEmail' | 'lifecycleEmails'

interface Sent {
  method: string
  to: string
  unsubscribeUrl: string
}

const inDays = (days: number) => DateTime.now().startOf('day').plus({ days })

/** Une organisation qui déclenche la campagne voulue. */
async function organizationWith(decor: (organizationId: number) => Promise<unknown>) {
  const org = await OrganizationFactory.create()
  await decor(org.id)
  return org
}

const task = (subject: 'engine' | 'boat', days: number) => async (organizationId: number) => {
  const boat = await BoatFactory.merge({ organizationId }).create()
  await BoatMaintenanceTask.create({
    boatId: boat.id,
    subject,
    title: 'Vidange',
    status: 'open',
    dueAt: inDays(days),
  })
}

const document = (days: number) => async (organizationId: number) => {
  const boat = await BoatFactory.merge({ organizationId }).create()
  await BoatDocument.create({
    boatId: boat.id,
    organizationId,
    type: 'insurance',
    expiresAt: inDays(days),
  })
}

const CAMPAIGNS: {
  name: string
  setting: ReminderSetting
  decor: (organizationId: number) => Promise<unknown>
  run: (service: ReminderEmailService) => Promise<void>
}[] = [
  {
    name: 'bateaux incomplets',
    setting: 'lifecycleEmails',
    decor: (organizationId) =>
      BoatFactory.merge({
        organizationId,
        type: null,
        registrationNumber: null,
        lengthM: null,
        yearBuilt: null,
      }).create(),
    run: (s) => s.sendIncompleteBoatReminders(),
  },
  {
    name: 'ports incomplets',
    setting: 'lifecycleEmails',
    decor: (organizationId) =>
      Port.create({ organizationId, name: 'Port du Crouesty', city: null, country: null }),
    run: (s) => s.sendIncompletePortReminders(),
  },
  {
    name: 'tâches en retard',
    setting: 'deadlineReminderEmail',
    decor: task('boat', -3),
    run: (s) => s.sendOverdueTaskReminders(),
  },
  {
    name: 'maintenance moteur',
    setting: 'deadlineReminderEmail',
    decor: task('engine', 10),
    run: (s) => s.sendEngineTaskReminders(),
  },
  {
    name: 'inspections bateau',
    setting: 'deadlineReminderEmail',
    decor: task('boat', 10),
    run: (s) => s.sendBoatCheckReminders(),
  },
  {
    name: 'documents à 30 jours',
    setting: 'deadlineReminderEmail',
    decor: document(20),
    run: (s) => s.sendDocumentExpirationReminders(8, 30),
  },
  {
    name: 'documents à 7 jours',
    setting: 'deadlineReminderEmail',
    decor: document(3),
    run: (s) => s.sendDocumentExpirationReminders(0, 7),
  },
  {
    name: 'certifications',
    setting: 'deadlineReminderEmail',
    decor: async (organizationId) => {
      const crew = await CrewMemberFactory.merge({ organizationId }).create()
      await CrewCertification.create({ crewMemberId: crew.id, type: 'vhf', expiresAt: inDays(7) })
    },
    run: (s) => s.sendCrewCertificationReminders(),
  },
]

test.group('Rappels par e-mail — désinscription (#1317)', (group) => {
  let sent: Sent[] = []
  const sentTo = (user: User) => sent.filter((email) => email.to === user.email)

  group.each.setup(async () => {
    // Les campagnes lisent toutes les organisations et la suite `integration`
    // partage une transaction : on repart sans les échéances des autres tests.
    await BoatMaintenanceTask.query().delete()
    await BoatDocument.query().delete()
    await CrewCertification.query().delete()
    sent = []
    const fake = new Proxy(
      {},
      {
        // `then` absent : sinon le conteneur prendrait le double pour une promesse.
        get: (_, method) =>
          typeof method === 'string' && method.startsWith('send')
            ? async (params: Omit<Sent, 'method'>) => {
                sent.push({ ...params, method })
              }
            : undefined,
      }
    )
    app.container.swap(EmailQueueService, () => fake as unknown as EmailQueueService)
    return () => app.container.restore(EmailQueueService)
  })

  const adminOf = async (organizationId: number, overrides: Partial<User> = {}) => {
    const user = await UserFactory.merge({ organizationId, ...overrides }).create()
    await OrganizationMembership.create({ userId: user.id, organizationId, role: 'admin' })
    return user
  }

  for (const { name, setting, decor, run } of CAMPAIGNS) {
    test(`${name} : seul l'admin qui a coupé « ${setting} » ne le reçoit pas`, async ({
      assert,
    }) => {
      const org = await organizationWith(decor)
      const other = setting === 'lifecycleEmails' ? 'deadlineReminderEmail' : 'lifecycleEmails'
      const subscribed = await adminOf(org.id)
      const unsubscribed = await adminOf(org.id, { [setting]: false })
      const otherSettingOff = await adminOf(org.id, { [other]: false })

      await run(await app.container.make(ReminderEmailService))

      assert.lengthOf(sentTo(subscribed), 1)
      assert.lengthOf(sentTo(unsubscribed), 0)
      assert.lengthOf(sentTo(otherSettingOff), 1)

      const preferences = await app.container.make(NotificationPreferenceService)
      const token = sentTo(subscribed)[0]!.unsubscribeUrl.split('/').pop()!
      if (setting === 'lifecycleEmails') {
        const user = await preferences.resolveLifecycleUnsubscribeToken(token)
        assert.equal(user?.id, subscribed.id)
      } else {
        const resolved = await preferences.resolveUnsubscribeToken(token)
        assert.equal(resolved?.user.id, subscribed.id)
        assert.equal(resolved?.target, 'deadlines')
      }
    })
  }
})
