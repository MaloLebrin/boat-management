import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import BoatReservationCrewMember from '#models/boat_reservation_crew_member'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { createBoatForUser, createCharterAdminUser } from '#tests/browser/helpers'
import { field } from '#tests/browser/rental_helpers'
import { truncateDb } from '#tests/utils/db'

async function decor() {
  const user = await createCharterAdminUser()
  const organizationId = user.organizationId!
  const boat = await createBoatForUser(user, { name: 'Ondine' })
  const reservation = await BoatReservationFactory.merge({
    boatId: boat.id,
    organizationId,
    status: 'confirmed',
    type: 'skippered',
    clientName: 'Camille Voile',
  }).create()
  const skipper = await CrewMemberFactory.merge({
    organizationId,
    firstName: 'Yann',
    lastName: 'Le Goff',
  }).create()
  return { user, boat, reservation, skipper }
}

test.group("E2E · Équipage d'une réservation", (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('affecter un skipper depuis la liste des réservations', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, boat, reservation, skipper } = await decor()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/reservations`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: "Crew of Camille Voile's reservation" }).click()
    await page.waitForURL(`**/boats/${boat.id}/reservations/${reservation.id}/crew`)
    const missing = page.getByText('Skippered charter: no skipper assigned.')
    await missing.waitFor()

    await page.getByRole('radio', { name: 'Yann Le Goff' }).check()
    await field(page, 'Notes').fill('Embarque au ponton B')
    await page.getByRole('button', { name: 'Assign', exact: true }).click()

    const onBoard = page.locator('[data-testid="reservation-crew-list"]')
    await onBoard.getByText('Yann Le Goff').waitFor()
    await onBoard.getByText('Skipper', { exact: true }).waitFor()
    await missing.waitFor({ state: 'detached' })

    const assignment = await BoatReservationCrewMember.query()
      .where('reservationId', reservation.id)
      .firstOrFail()
    assert.equal(assignment.crewMemberId, skipper.id)
    // Rôle proposé d'office par une location avec skipper.
    assert.equal(assignment.role, 'skipper')
    assert.equal(assignment.notes, 'Embarque au ponton B')
  })

  test("retirer un équipier de l'embarquement", async ({ browserContext, visit, assert }) => {
    const { user, boat, reservation, skipper } = await decor()
    const assignment = await BoatReservationCrewMember.create({
      reservationId: reservation.id,
      crewMemberId: skipper.id,
      role: 'skipper',
    })
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/reservations/${reservation.id}/crew`)
    await page.waitForLoadState('networkidle')
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Remove Yann Le Goff from the crew' }).click()
    await page.locator('[data-testid="reservation-crew-empty"]').waitFor()
    // De nouveau disponible pour cette réservation.
    await page.getByRole('radio', { name: 'Yann Le Goff' }).waitFor()

    assert.isNull(await BoatReservationCrewMember.find(assignment.id))
  })
})
