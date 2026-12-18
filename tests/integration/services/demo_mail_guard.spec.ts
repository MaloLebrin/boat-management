import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Organization from '#models/organization'
import EmailQueueService from '#services/email_queue_service'
import QueueDedupService from '#services/queue_dedup_service'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { DEMO_EMAIL, DEMO_ORG_SLUG } from '#shared/constants/demo'

/**
 * Le compte démo ne reçoit ni n'envoie d'e-mail : `EmailQueueService` écarte
 * tout envoi adressé à `DEMO_EMAIL` et tout envoi émis au nom de
 * l'organisation démo, avant la mise en file.
 */
async function demoOrganization(): Promise<Organization> {
  const existing = await Organization.query().where('slug', DEMO_ORG_SLUG).first()
  return existing ?? OrganizationFactory.merge({ slug: DEMO_ORG_SLUG }).create()
}

test.group('EmailQueueService — compte démo (integration)', (group) => {
  let enqueued: string[] = []

  group.each.setup(() => {
    enqueued = []
    app.container.swap(
      QueueDedupService,
      () =>
        ({
          enqueueUnique: async (options: { key: string }) => {
            enqueued.push(options.key)
            return { enqueued: true, key: options.key }
          },
        }) as unknown as QueueDedupService
    )
    return () => app.container.restore(QueueDedupService)
  })

  test('nothing is sent to the demo address, whatever its case', async ({ assert }) => {
    const service = await app.container.make(EmailQueueService)

    await service.sendWelcome({ to: DEMO_EMAIL, name: 'Démo' })
    await service.sendPasswordReset({
      to: ` ${DEMO_EMAIL.toUpperCase()} `,
      resetUrl: 'https://app.test/reset/abc',
    })

    assert.deepEqual(enqueued, [])
  })

  test('nothing leaves the demo organization', async ({ assert }) => {
    const org = await demoOrganization()
    const service = await app.container.make(EmailQueueService)

    await service.sendInvoice({
      invoiceId: 1,
      organizationId: org.id,
      to: 'a@example.com',
      locale: 'fr',
    })
    await service.sendRentalContract({
      contractId: 1,
      organizationId: org.id,
      to: 'a@example.com',
      locale: 'fr',
    })
    await service.sendInspection({
      inspectionId: 1,
      organizationId: org.id,
      to: 'a@example.com',
      locale: 'fr',
    })
    await service.sendInvitation({
      to: 'a@example.com',
      organizationId: org.id,
      inviterName: 'Démo',
      orgName: org.name,
      acceptUrl: 'https://app.test/invitations/x',
    })
    const reminder = await service.sendInvoiceReminder({
      invoiceId: 1,
      organizationId: org.id,
      to: 'a@example.com',
      locale: 'fr',
      tier: 1,
      dedupKey: 'invoice_reminder:1:1',
    })

    assert.deepEqual(enqueued, [])
    assert.isFalse(reminder.enqueued)
  })

  test('a real organization still sends its e-mails', async ({ assert }) => {
    const org = await OrganizationFactory.create()
    const service = await app.container.make(EmailQueueService)

    await service.sendInvoice({
      invoiceId: 1,
      organizationId: org.id,
      to: 'a@example.com',
      locale: 'fr',
    })
    await service.sendInvitation({
      to: 'a@example.com',
      organizationId: org.id,
      inviterName: 'Alice',
      orgName: org.name,
      acceptUrl: 'https://app.test/invitations/x',
    })
    await service.sendWelcome({ to: 'alice@example.com', name: 'Alice' })

    assert.lengthOf(enqueued, 3)
  })
})
