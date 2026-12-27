import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import BoatDocument from '#models/boat_document'
import BoatMaintenanceTask from '#models/boat_maintenance_task'
import OrganizationMembership from '#models/organization_membership'
import EmailQueueService from '#services/email_queue_service'
import ReminderEmailService from '#services/reminder_email_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'

/**
 * Un bateau dans la corbeille garde ses tâches et ses documents. Il ne doit ni
 * déclencher de rappel, ni empêcher ceux des autres bateaux (#1321).
 */

const inDays = (days: number) => DateTime.now().startOf('day').plus({ days })

const task = (subject: 'engine' | 'boat', days: number) => (boatId: number) =>
  BoatMaintenanceTask.create({
    boatId,
    subject,
    title: 'Vidange',
    status: 'open',
    dueAt: inDays(days),
  })

const document = (days: number) => (boatId: number, organizationId: number) =>
  BoatDocument.create({ boatId, organizationId, type: 'insurance', expiresAt: inDays(days) })

const CAMPAIGNS: {
  name: string
  decor: (boatId: number, organizationId: number) => Promise<unknown>
  run: (service: ReminderEmailService) => Promise<void>
}[] = [
  { name: 'tâches en retard', decor: task('boat', -3), run: (s) => s.sendOverdueTaskReminders() },
  {
    name: 'maintenance moteur',
    decor: task('engine', 10),
    run: (s) => s.sendEngineTaskReminders(),
  },
  { name: 'inspections', decor: task('boat', 10), run: (s) => s.sendBoatCheckReminders() },
  {
    name: 'documents',
    decor: document(20),
    run: (s) => s.sendDocumentExpirationReminders(8, 30),
  },
]

test.group('Rappels par e-mail — bateau dans la corbeille (#1321)', (group) => {
  let recipients: string[] = []

  group.each.setup(async () => {
    // Les campagnes lisent toutes les organisations et la suite `integration`
    // partage une transaction : on repart sans les échéances des autres tests.
    await BoatMaintenanceTask.query().delete()
    await BoatDocument.query().delete()
    recipients = []
    const record = async ({ to }: { to: string }) => {
      recipients.push(to)
    }
    const fake = {
      sendReminderOverdueTasks: record,
      sendReminderEngineTasks: record,
      sendReminderBoatCheckTasks: record,
      sendReminderDocumentExpiry: record,
    }
    app.container.swap(EmailQueueService, () => fake as unknown as EmailQueueService)
    return () => app.container.restore(EmailQueueService)
  })

  const adminWithBoat = async () => {
    const organization = await OrganizationFactory.create()
    const user = await UserFactory.merge({ organizationId: organization.id }).create()
    await OrganizationMembership.create({
      userId: user.id,
      organizationId: organization.id,
      role: 'admin',
    })
    const boat = await BoatFactory.merge({ organizationId: organization.id }).create()
    return { user, boat, organization }
  }

  for (const { name, decor, run } of CAMPAIGNS) {
    test(`${name} : rien pour le bateau en corbeille, l'autre organisation est prévenue`, async ({
      assert,
    }) => {
      const trashed = await adminWithBoat()
      const active = await adminWithBoat()
      await decor(trashed.boat.id, trashed.organization.id)
      await decor(active.boat.id, active.organization.id)
      await trashed.boat.merge({ deletedAt: DateTime.now() }).save()

      await run(await app.container.make(ReminderEmailService))

      assert.deepEqual(recipients, [active.user.email])
    })
  }
})
