import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import BoatReservationCrewMember from '#models/boat_reservation_crew_member'
import CrewCertification from '#models/crew_certification'
import CrewMember from '#models/crew_member'
import CrewUnavailability from '#models/crew_unavailability'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { CrewMemberFactory } from '#database/factories/crew_member_factory'
import { truncateDb } from '#tests/utils/db'
import { createAdminUser, createBoatForUser, createCharterAdminUser } from '#tests/browser/helpers'
import { waitForMessage } from '#tests/browser/account_helpers'

test.group('E2E · Équipage', (group) => {
  group.each.setup(() => truncateDb())

  test('ajouter un équipier et son titre, le modifier, le supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createAdminUser()
    await browserContext.loginAs(user)

    const page = await visit('/crew')
    await page.waitForLoadState('networkidle')
    page.on('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: '+ Add a crew member' }).first().click()
    await page.locator('input[name="firstName"]').fill('Yann')
    await page.locator('input[name="lastName"]').fill('Le Gall')
    await page.locator('input[name="email"]').fill('yann@example.com')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByRole('link', { name: 'Yann Le Gall' }).waitFor()

    const member = await CrewMember.findByOrFail('email', 'yann@example.com')
    assert.equal(member.organizationId, user.organizationId)

    await page.getByRole('button', { name: '+ Add a certification' }).click()
    await page.locator('select[name="type"]').selectOption('captain_200')
    await page.locator('input[name="referenceNumber"]').fill('C200-42')
    await page.locator('input[name="expiresAt"]').fill('2099-06-15')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByTestId('crew-cert-badge').filter({ hasText: 'C200-42' }).waitFor()
    const certification = await CrewCertification.findByOrFail('crewMemberId', member.id)
    assert.equal(certification.type, 'captain_200')
    assert.equal(certification.expiresAt!.toISODate(), '2099-06-15')

    await page.getByRole('button', { name: 'Edit crew member' }).click()
    await page.locator('input[name="lastName"]').fill('Le Goff')
    await page.locator('input[name="phone"]').fill('0612345678')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByRole('link', { name: 'Yann Le Goff' }).waitFor()
    await member.refresh()
    assert.equal(member.lastName, 'Le Goff')
    assert.equal(member.phone, '0612345678')

    // Le premier « Delete » est celui du titre, le dernier celui de l'équipier.
    await page.getByRole('button', { name: 'Delete', exact: true }).last().click()
    await page.getByText('No crew members registered.').waitFor()
    assert.isNull(await CrewMember.find(member.id))
  })

  test('une indisponibilité déclarée se lit sur le planning, puis se retire', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createCharterAdminUser()
    const member = await CrewMemberFactory.merge({
      organizationId: user.organizationId!,
      firstName: 'Yann',
      lastName: 'Le Gall',
    }).create()
    await browserContext.loginAs(user)
    // Le planning couvre quatre semaines : dix jours plus loin y est toujours.
    const start = DateTime.now().plus({ days: 10 })
    const day = (offset: number) => start.plus({ days: offset }).toISODate()

    const page = await visit(`/crew/${member.id}`)
    await page.waitForLoadState('networkidle')
    page.on('dialog', (dialog) => void dialog.accept())
    const form = page.getByTestId('crew-unavailability-form')
    await form.locator('input[type="date"]').first().fill(day(0))
    await form.locator('input[type="date"]').last().fill(day(2))
    await form.locator('input[type="text"]').fill('Congés')
    await form.getByRole('button', { name: 'Add unavailability' }).click()
    const list = page.getByTestId('crew-unavailabilities')
    await list.getByText('Congés').waitFor()

    const row = await CrewUnavailability.findByOrFail('crewMemberId', member.id)
    assert.equal(row.startsOn.toISODate(), day(0))
    assert.equal(row.endsOn.toISODate(), day(2))

    await page.getByRole('link', { name: 'Crew members' }).last().click()
    await page.getByTestId('crew-planning-link').click()
    await page.waitForURL('**/crew/planning')
    const cell = (offset: number) => page.getByTestId(`crew-cell-${member.id}-${day(offset)}`)
    await cell(0).getByText('Off').waitFor()
    assert.equal(await cell(2).getAttribute('title'), 'Unavailable: Congés')
    const nextDay = await cell(3).innerText()
    assert.equal(nextDay.trim(), '')

    await page.getByTestId('crew-planning-grid').getByRole('link', { name: 'Yann Le Gall' }).click()
    await page.waitForURL(`**/crew/${member.id}`)
    await list.getByRole('button', { name: 'Delete' }).click()
    await page.getByText('No unavailability declared.').waitFor()
    assert.isNull(await CrewUnavailability.find(row.id))
  })

  test('affecter un skipper à une réservation, le voir au planning, le retirer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const user = await createCharterAdminUser()
    const boat = await createBoatForUser(user, { name: 'Ondine' })
    const member = await CrewMemberFactory.merge({
      organizationId: user.organizationId!,
      firstName: 'Yann',
      lastName: 'Le Gall',
    }).create()
    const startsAt = DateTime.now().plus({ days: 10 }).set({ hour: 10 }).startOf('hour')
    const reservation = await BoatReservationFactory.merge({
      boatId: boat.id,
      organizationId: user.organizationId!,
      status: 'confirmed',
      type: 'skippered',
      clientName: 'Alice Martin',
      startsAt,
      endsAt: startsAt.plus({ days: 2 }),
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/reservations/${reservation.id}/crew`)
    await page.waitForLoadState('networkidle')
    page.on('dialog', (dialog) => void dialog.accept())
    await page.getByTestId('reservation-crew-empty').waitFor()
    await page.getByRole('radio', { name: /Yann Le Gall/ }).check()
    await page.getByRole('button', { name: 'Assign', exact: true }).click()
    const crew = page.getByTestId('reservation-crew-list')
    await crew.getByText('Yann Le Gall').waitFor()

    const assignment = await BoatReservationCrewMember.findByOrFail('reservationId', reservation.id)
    assert.equal(assignment.crewMemberId, member.id)
    assert.equal(assignment.role, 'skipper')

    await page.goto('/crew/planning')
    const cell = page.getByTestId(`crew-cell-${member.id}-${startsAt.toISODate()}`)
    await cell.getByText('Ond').waitFor()
    assert.equal(await cell.getAttribute('title'), 'Ondine — Alice Martin (Skipper)')

    await page.goto(`/boats/${boat.id}/reservations/${reservation.id}/crew`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Remove Yann Le Gall from the crew' }).click()
    await waitForMessage(page, 'Crew member removed from the reservation.')
    await page.getByTestId('reservation-crew-empty').waitFor()
    assert.isNull(await BoatReservationCrewMember.find(assignment.id))
  })
})
