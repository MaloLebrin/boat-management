import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import type Boat from '#models/boat'
import type User from '#models/user'
import BoatDocument from '#models/boat_document'
import BoatReservationCrewMember from '#models/boat_reservation_crew_member'
import Notification from '#models/notification'
import CrewPlanningService from '#services/crew_planning_service'
import NotificationScanService from '#services/notification_scan_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatMaintenanceTaskFactory } from '#database/factories/boat_maintenance_task_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { BoatSafetyEquipmentFactory } from '#database/factories/boat_safety_equipment_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { createCharterAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Un bateau dans la corbeille garde ses échéances et ses réservations. Il ne
 * doit ni produire de notification, ni bloquer celles des autres (#1325).
 */

const inDays = (days: number) => DateTime.now().startOf('day').plus({ days })

const task = (days: number) => (boat: Boat) =>
  BoatMaintenanceTaskFactory.merge({
    boatId: boat.id,
    status: 'open',
    dueAt: inDays(days),
  }).create()

const document = (days: number) => (boat: Boat) =>
  BoatDocument.create({
    boatId: boat.id,
    organizationId: boat.organizationId,
    type: 'insurance',
    expiresAt: inDays(days),
  })

const equipment =
  (dates: { expiryDate: DateTime | null; purchasedAt?: DateTime }) => (boat: Boat) =>
    BoatSafetyEquipmentFactory.merge({ boatId: boat.id, equipmentType: 'flare', ...dates }).create()

const reservation = (startsAt: DateTime, amounts: object) => (boat: Boat) =>
  BoatReservationFactory.merge({
    boatId: boat.id,
    organizationId: boat.organizationId,
    status: 'confirmed',
    startsAt,
    endsAt: startsAt.plus({ days: 2 }),
    ...amounts,
  }).create()

/**
 * Demain 10 h, à Paris. Se calcule dans le test, jamais au chargement du
 * fichier : la suite peut passer minuit entre les deux (#1354).
 */
const tomorrow = (now: DateTime) => now.setZone('Europe/Paris').plus({ days: 1 }).set({ hour: 10 })

const SCANS: { type: string; decor: (boat: Boat, now: DateTime) => Promise<unknown> }[] = [
  { type: 'maintenance.overdue', decor: task(-3) },
  { type: 'maintenance.due_soon', decor: task(5) },
  { type: 'document.expired', decor: document(-3) },
  { type: 'document.expiring_soon', decor: document(5) },
  { type: 'safety_equipment.expired', decor: equipment({ expiryDate: inDays(-3) }) },
  { type: 'safety_equipment.expiring_soon', decor: equipment({ expiryDate: inDays(5) }) },
  {
    type: 'safety_equipment.expired',
    decor: equipment({ expiryDate: null, purchasedAt: inDays(-365 * 20) }),
  },
  {
    type: 'reservation.balance_due',
    decor: reservation(inDays(4), {
      paymentStatus: 'unpaid',
      totalPrice: 1000,
      depositAmount: null,
      paidAmount: 0,
    }),
  },
  {
    type: 'reservation.starts_tomorrow',
    decor: (boat, now) => reservation(tomorrow(now), { paymentStatus: 'paid' })(boat),
  },
]

async function fleet(): Promise<{ admin: User; trashed: Boat; alive: Boat }> {
  const admin = await createCharterAdminUser()
  const organizationId = admin.organizationId!
  return {
    admin,
    trashed: await BoatFactory.merge({ organizationId }).create(),
    alive: await BoatFactory.merge({ organizationId }).create(),
  }
}

const trash = (boat: Boat) => boat.merge({ deletedAt: DateTime.now() }).save()

test.group('Notifications quotidiennes — bateau dans la corbeille (#1325)', (group) => {
  group.each.setup(() => truncateDb())

  for (const [index, { type, decor }] of SCANS.entries()) {
    test(`${index + 1}. ${type} : seul le bateau hors corbeille est signalé`, async ({
      assert,
    }) => {
      const now = DateTime.now()
      const { admin, trashed, alive } = await fleet()
      await decor(trashed, now)
      await decor(alive, now)
      await trash(trashed)

      const service = await app.container.make(NotificationScanService)
      await service.run(admin.organizationId!, now)

      const notifications = await Notification.query().where('userId', admin.id).where('type', type)
      assert.deepEqual(
        notifications.map((n) => (n.metadata as { boatId: number }).boatId),
        [alive.id]
      )
    })
  }

  test("l'équipier n'est rappelé la veille que pour le bateau hors corbeille", async ({
    assert,
  }) => {
    const { admin, trashed, alive } = await fleet()
    const member = await CrewMemberFactory.merge({
      organizationId: admin.organizationId!,
      email: admin.email,
    }).create()
    // Jour de Paris des deux côtés : le même « demain » quel que soit le fuseau du processus.
    const now = DateTime.now().setZone('Europe/Paris')
    const startsAt = tomorrow(now)
    for (const boat of [trashed, alive]) {
      const { id } = await reservation(startsAt, {})(boat)
      await BoatReservationCrewMember.create({
        reservationId: id,
        crewMemberId: member.id,
        role: 'crew',
        notes: null,
      })
    }
    await trash(trashed)

    const service = await app.container.make(CrewPlanningService)
    assert.equal(await service.sendDayBeforeReminders(now, admin.organizationId!), 1)

    const reminder = await Notification.query()
      .where('userId', admin.id)
      .where('type', 'crew.assignment_reminder')
      .firstOrFail()
    assert.include(reminder.body!, alive.name)
  })
})
