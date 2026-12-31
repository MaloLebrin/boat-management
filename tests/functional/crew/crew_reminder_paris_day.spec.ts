import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime, Settings } from 'luxon'
import BoatReservationCrewMember from '#models/boat_reservation_crew_member'
import Notification from '#models/notification'
import CrewPlanningService from '#services/crew_planning_service'
import OrganizationJobFanOutService from '#services/organization_job_fan_out_service'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { createCharterAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Notifications aux équipiers à l'heure de Paris (#1355), quel que soit le
 * fuseau du serveur ou celui de l'instant reçu : la veille du départ se compte
 * en jours de Paris, et les horaires s'écrivent à l'heure de Paris.
 */

const PARIS = 'Europe/Paris'
const paris = (iso: string) => DateTime.fromISO(iso, { zone: PARIS })

/** Départs à 01:00 à Paris : encore la veille en UTC, été comme hiver. */
const SEASONS = [
  {
    season: 'été',
    startsAt: '2026-07-16T01:00',
    endsAt: '2026-07-18T18:30',
    twoDaysBefore: '2026-07-14T07:00',
    dayBefore: '2026-07-15T07:00',
    fr: ['16/07/2026 01:00', '18/07/2026 18:30'],
    en: ['07/16/2026, 01:00 AM', '07/18/2026, 06:30 PM'],
  },
  {
    season: 'hiver',
    startsAt: '2026-01-16T00:30',
    endsAt: '2026-01-18T18:30',
    twoDaysBefore: '2026-01-14T07:00',
    dayBefore: '2026-01-15T07:00',
    fr: ['16/01/2026 00:30', '18/01/2026 18:30'],
    en: ['01/16/2026, 12:30 AM', '01/18/2026, 06:30 PM'],
  },
]

/** Une réservation et un équipier qui a un compte dans l'organisation. */
async function departure(startsAt: string, endsAt: string, locale = 'fr') {
  const admin = await createCharterAdminUser()
  await admin.merge({ locale }).save()
  const organizationId = admin.organizationId!
  const boat = await BoatFactory.merge({ organizationId }).create()
  const reservation = await BoatReservationFactory.merge({
    boatId: boat.id,
    organizationId,
    status: 'confirmed',
    startsAt: paris(startsAt),
    endsAt: paris(endsAt),
  }).create()
  const member = await CrewMemberFactory.merge({ organizationId, email: admin.email }).create()
  return { organizationId, reservation, member }
}

/** La même, équipier déjà embarqué : prête pour le rappel. */
async function boarded(startsAt: string, endsAt: string, locale = 'fr') {
  const { organizationId, reservation, member } = await departure(startsAt, endsAt, locale)
  await BoatReservationCrewMember.create({
    reservationId: reservation.id,
    crewMemberId: member.id,
    role: 'crew',
    notes: null,
  })
  return organizationId
}

async function bodyOf(type: 'crew.assigned' | 'crew.assignment_reminder') {
  const notification = await Notification.query().where('type', type).firstOrFail()
  return notification.body!
}

test.group('Équipiers — rappel de la veille au jour de Paris (#1355)', (group) => {
  group.each.setup(() => truncateDb())
  group.each.teardown(() => {
    Settings.now = () => Date.now()
  })

  for (const { season, startsAt, endsAt, twoDaysBefore, dayBefore } of SEASONS) {
    for (const zone of ['utc', PARIS]) {
      test(`${season}, instant en ${zone} : rien l’avant-veille, un seul rappel la veille`, async ({
        assert,
      }) => {
        const organizationId = await boarded(startsAt, endsAt)
        const service = await app.container.make(CrewPlanningService)
        const scan = (at: string) =>
          service.sendDayBeforeReminders(paris(at).setZone(zone), organizationId)

        assert.equal(await scan(twoDaysBefore), 0)
        assert.equal(await scan(dayBefore), 1)
        assert.equal(await scan(dayBefore), 0)
      })
    }
  }

  test('la fenêtre couvre tout le jour de Paris, et lui seul', async ({ assert }) => {
    const service = await app.container.make(CrewPlanningService)
    const remindedOnThe15th = async (startsAt: string) => {
      const organizationId = await boarded(startsAt, '2026-07-20T18:00')
      return service.sendDayBeforeReminders(
        paris('2026-07-15T07:00').setZone('utc'),
        organizationId
      )
    }

    assert.equal(await remindedOnThe15th('2026-07-15T23:59'), 0)
    assert.equal(await remindedOnThe15th('2026-07-16T00:00'), 1)
    assert.equal(await remindedOnThe15th('2026-07-16T23:59'), 1)
    assert.equal(await remindedOnThe15th('2026-07-17T00:00'), 0)
  })

  test('même rappel que le job tourne le jour de sa distribution ou soit rejoué le lendemain', async ({
    assert,
  }) => {
    const service = await app.container.make(CrewPlanningService)
    const fanOut = await app.container.make(OrganizationJobFanOutService)
    const day = '2026-07-15'

    for (const runsAt of ['2026-07-15T07:00', '2026-07-16T00:30']) {
      const organizationId = await boarded('2026-07-16T01:00', '2026-07-18T18:30')
      const frozenAt = paris(runsAt).toMillis()
      Settings.now = () => frozenAt
      const now = fanOut.referenceTime(day, 7)
      assert.equal(await service.sendDayBeforeReminders(now, organizationId), 1, runsAt)
    }
  })
})

test.group('Équipiers — horaires des notifications à l’heure de Paris (#1355)', (group) => {
  group.each.setup(() => truncateDb())

  for (const { season, startsAt, endsAt, dayBefore, ...expected } of SEASONS) {
    for (const locale of ['fr', 'en'] as const) {
      test(`${season}, ${locale} : départ et retour du rappel`, async ({ assert }) => {
        const organizationId = await boarded(startsAt, endsAt, locale)
        const service = await app.container.make(CrewPlanningService)
        await service.sendDayBeforeReminders(paris(dayBefore), organizationId)

        const body = await bodyOf('crew.assignment_reminder')
        for (const time of expected[locale]) assert.include(body, time)
      })

      test(`${season}, ${locale} : départ et retour de l’affectation`, async ({ assert }) => {
        const { organizationId, reservation, member } = await departure(startsAt, endsAt, locale)
        const service = await app.container.make(CrewPlanningService)
        await service.assign(organizationId, reservation, { crewMemberId: member.id, role: 'crew' })

        const body = await bodyOf('crew.assigned')
        for (const time of expected[locale]) assert.include(body, time)
      })
    }
  }
})
