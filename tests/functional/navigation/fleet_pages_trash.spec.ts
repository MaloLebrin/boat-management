import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import type Boat from '#models/boat'
import BoatReservationCrewMember from '#models/boat_reservation_crew_member'
import type NavigationLog from '#models/navigation_log'
import CrewPlanningService from '#services/crew_planning_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatFuelLogFactory } from '#database/factories/boat_fuel_log_factory'
import { BoatIncidentFactory } from '#database/factories/boat_incident_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { NavigationLogFactory } from '#database/factories/navigation_log_factory'
import { createCharterAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Un bateau dans la corbeille garde ses sorties, pleins, incidents et
 * réservations. Les écrans de flotte s'affichent sans eux (#1326).
 */

async function fleet() {
  const admin = await createCharterAdminUser()
  const organizationId = admin.organizationId!
  return {
    admin,
    organizationId,
    trashed: await BoatFactory.merge({ organizationId }).create(),
    alive: await BoatFactory.merge({ organizationId }).create(),
  }
}

const trash = (boat: Boat) => boat.merge({ deletedAt: DateTime.now() }).save()

const PAGES = [
  { path: '/navigation/logbook', prop: 'logs', factory: NavigationLogFactory },
  { path: '/navigation/fuel', prop: 'logs', factory: BoatFuelLogFactory },
  { path: '/navigation/incidents', prop: 'incidents', factory: BoatIncidentFactory },
] as const

test.group('Pages de flotte — bateau dans la corbeille (#1326)', (group) => {
  group.each.setup(() => truncateDb())

  for (const { path, prop, factory } of PAGES) {
    test(`${path} s'affiche sans les lignes du bateau, qui reviennent à la restauration`, async ({
      client,
      assert,
    }) => {
      const { admin, organizationId, trashed, alive } = await fleet()
      for (const boat of [trashed, alive]) {
        await factory.merge({ boatId: boat.id, organizationId }).create()
      }
      const boatIds = async () => {
        const page = await client.get(path).loginAs(admin).withInertia()
        page.assertStatus(200)
        const rows = (page.inertiaProps as Record<string, { boatId: number }[]>)[prop]
        return rows.map((row) => row.boatId)
      }

      await trash(trashed)
      assert.deepEqual(await boatIds(), [alive.id])

      await trashed.merge({ deletedAt: null }).save()
      assert.sameMembers(await boatIds(), [trashed.id, alive.id])
    })
  }
})

test.group("Planning d'équipage — bateau dans la corbeille (#1326)", (group) => {
  group.each.setup(() => truncateDb())

  /** Un équipier affecté le même jour sur un bateau en corbeille et sur un autre. */
  async function assignedCrew() {
    const context = await fleet()
    const member = await CrewMemberFactory.merge({
      organizationId: context.organizationId,
    }).create()
    const startsAt = DateTime.now().plus({ days: 2 }).startOf('hour')
    const endsAt = startsAt.plus({ hours: 4 })
    for (const boat of [context.trashed, context.alive]) {
      const reservation = await BoatReservationFactory.merge({
        boatId: boat.id,
        organizationId: context.organizationId,
        status: 'confirmed',
        startsAt,
        endsAt,
      }).create()
      await BoatReservationCrewMember.create({
        reservationId: reservation.id,
        crewMemberId: member.id,
        role: 'crew',
        notes: null,
      })
    }
    await trash(context.trashed)
    const service = await app.container.make(CrewPlanningService)
    return { ...context, member, startsAt, endsAt, service }
  }

  test('le planning ne montre que le bateau hors corbeille', async ({ client, assert }) => {
    const { admin, alive } = await assignedCrew()
    const page = await client.get('/crew/planning').loginAs(admin).withInertia()
    page.assertStatus(200)
    const { planning } = page.inertiaProps as {
      planning: { rows: { entries: { boatId: number }[] }[] }
    }
    assert.deepEqual(
      planning.rows.flatMap((row) => row.entries.map((entry) => entry.boatId)),
      [alive.id]
    )
  })

  test("les prochaines affectations lues par l'assistant l'ignorent", async ({ assert }) => {
    const { organizationId, alive, service } = await assignedCrew()
    const upcoming = await service.listUpcoming(organizationId, 7)
    assert.deepEqual(
      upcoming.map((row) => row.boatName),
      [alive.name]
    )
  })

  test("sa réservation n'occupe plus l'équipier", async ({ assert }) => {
    const { alive, member, startsAt, endsAt, service } = await assignedCrew()
    const conflicts = await service.conflictsByMember([member.id], { startsAt, endsAt }, null)
    assert.deepEqual(
      (conflicts.get(member.id) ?? []).map((conflict) => conflict.label?.split(' — ')[0]),
      [alive.name]
    )
  })

  test("l'historique de l'équipier ignore ses réservations et ses sorties", async ({ assert }) => {
    const { organizationId, trashed, alive, member, service } = await assignedCrew()
    for (const boat of [trashed, alive]) {
      const log: NavigationLog = await NavigationLogFactory.merge({
        boatId: boat.id,
        organizationId,
      }).create()
      await log.related('crew').attach({ [member.id]: { role: 'crew' } })
    }
    const history = await service.historyFor(member, true)
    assert.deepEqual(history.map((entry) => [entry.kind, entry.boatId]).sort(), [
      ['navigation_log', alive.id],
      ['reservation', alive.id],
    ])
  })
})
