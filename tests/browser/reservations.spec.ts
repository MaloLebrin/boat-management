import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import type { Page } from 'playwright'
import BoatPricing from '#models/boat_pricing'
import BoatReservation from '#models/boat_reservation'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { ClientFactory } from '#database/factories/client_factory'
import { createBoatForUser, createCharterAdminUser } from '#tests/browser/helpers'
import { field, instantOf, upcomingDay } from '#tests/browser/rental_helpers'
import { truncateDb } from '#tests/utils/db'

/** Un bateau à 200 € la nuit, dont l'agenda est vide. */
async function decor() {
  const user = await createCharterAdminUser()
  const organizationId = user.organizationId!
  const boat = await createBoatForUser(user, { name: 'Ondine' })
  await BoatPricing.create({
    organizationId,
    boatId: boat.id,
    baseDailyPrice: '200',
    baseWeeklyPrice: null,
    depositAmount: null,
    minDays: null,
    maxDays: null,
    currency: 'EUR',
  })
  return { user, organizationId, boat, url: `/boats/${boat.id}/reservations` }
}

/** Le même, avec une option de quatre nuits au nom de Camille Voile. */
async function decorWithOption() {
  const base = await decor()
  const reservation = await BoatReservationFactory.merge({
    boatId: base.boat.id,
    organizationId: base.organizationId,
    status: 'option',
    clientName: 'Camille Voile',
    clientEmail: 'camille@example.com',
    startsAt: DateTime.fromISO(`${upcomingDay(10)}T10:00`),
    endsAt: DateTime.fromISO(`${upcomingDay(14)}T10:00`),
    totalPrice: '800.00',
  }).create()
  return { ...base, reservation }
}

function rowOf(page: Page, clientName: string) {
  return page.getByRole('row').filter({ hasText: clientName })
}

test.group('E2E · Réservations', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('créer une réservation pour un client connu, au prix estimé', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, organizationId, boat, url } = await decor()
    const client = await ClientFactory.merge({
      organizationId,
      firstName: 'Camille',
      lastName: 'Voile',
      status: 'active',
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    const form = page.locator('#reservation-form')
    const startsAt = `${upcomingDay(10)}T10:00`
    const endsAt = `${upcomingDay(14)}T10:00`
    await field(form, 'Start date').fill(startsAt)
    await field(form, 'End date').fill(endsAt)
    await field(form, 'Existing client (optional)').selectOption({ label: 'Camille Voile' })
    await field(form, 'Status').selectOption('confirmed')
    await field(form, 'Charter type').selectOption('bareboat')
    // Ni le nom ni le prix ne sont saisis : l'écran les remplit seul.
    assert.equal(await field(form, 'Client name').inputValue(), 'Camille Voile')
    assert.equal(await field(form, 'Total price (optional)').inputValue(), '800')
    await form.getByRole('button', { name: 'Save', exact: true }).click()

    await rowOf(page, 'Camille Voile').getByText('Confirmed').waitFor()

    const reservation = await BoatReservation.query().where('boatId', boat.id).firstOrFail()
    assert.equal(reservation.clientId, client.id)
    assert.equal(reservation.clientName, 'Camille Voile')
    assert.equal(reservation.status, 'confirmed')
    assert.equal(reservation.type, 'bareboat')
    assert.equal(Number(reservation.totalPrice), 800)
    assert.equal(reservation.startsAt.toMillis(), await instantOf(page, startsAt))
    assert.equal(reservation.endsAt.toMillis(), await instantOf(page, endsAt))
  })

  test('modifier les dates et le prix depuis la liste', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, url, reservation } = await decorWithOption()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Edit the reservation for Camille Voile' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit reservation' })
    const endsAt = `${upcomingDay(16)}T18:00`
    await field(dialog, 'End date').fill(endsAt)
    await field(dialog, 'Total price (optional)').fill('1250.50')
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()

    await dialog.waitFor({ state: 'detached' })
    await rowOf(page, 'Camille Voile').getByText('1,250.50').waitFor()

    const startsAt = reservation.startsAt.toMillis()
    await reservation.refresh()
    assert.equal(reservation.endsAt.toMillis(), await instantOf(page, endsAt))
    assert.equal(Number(reservation.totalPrice), 1250.5)
    // Les champs laissés tels quels ne bougent pas, l'arrivée comprise.
    assert.equal(reservation.startsAt.toMillis(), startsAt)
    assert.equal(reservation.status, 'option')
    assert.equal(reservation.clientEmail, 'camille@example.com')
  })

  test('annuler une réservation la garde dans la liste, au statut annulé', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, url, reservation } = await decorWithOption()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Edit the reservation for Camille Voile' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit reservation' })
    await field(dialog, 'Status').selectOption('cancelled')
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()

    await dialog.waitFor({ state: 'detached' })
    await rowOf(page, 'Camille Voile').getByText('Cancelled').waitFor()

    await reservation.refresh()
    assert.equal(reservation.status, 'cancelled')
  })

  test('supprimer une réservation après confirmation', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, url, reservation } = await decorWithOption()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    const remove = page.getByRole('button', { name: 'Delete the reservation for Camille Voile' })

    page.once('dialog', (dialog) => dialog.dismiss())
    await remove.click()
    assert.isNotNull(await BoatReservation.find(reservation.id))

    page.once('dialog', (dialog) => dialog.accept())
    await remove.click()
    await page.getByText('No reservations', { exact: true }).waitFor()

    assert.isNull(await BoatReservation.find(reservation.id))
  })

  test("encaisser l'acompte puis le solde", async ({ browserContext, visit, assert }) => {
    const { user, url, reservation } = await decorWithOption()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    await page
      .getByRole('button', { name: 'Payment for the reservation for Camille Voile' })
      .click()
    const panel = page.locator('[data-testid="reservation-payment-panel"]')
    await field(panel, 'Payment method').selectOption('card')
    await field(panel, 'Deposit amount').fill('300')
    await panel.getByRole('button', { name: 'Deposit received' }).click()
    // L'acompte encaissé, il ne reste que le solde à recevoir.
    await panel.getByRole('button', { name: 'Deposit received' }).waitFor({ state: 'detached' })
    await panel.getByText('€500.00').waitFor()

    await reservation.refresh()
    assert.equal(reservation.paymentStatus, 'deposit_paid')
    assert.equal(Number(reservation.paidAmount), 300)
    assert.isNotNull(reservation.depositPaidAt)
    assert.isNull(reservation.balancePaidAt)

    await panel.getByRole('button', { name: 'Balance received' }).click()
    await panel.getByRole('button', { name: 'Balance received' }).waitFor({ state: 'detached' })

    await reservation.refresh()
    assert.equal(reservation.paymentStatus, 'paid')
    assert.equal(reservation.paymentMethod, 'card')
    assert.equal(Number(reservation.paidAmount), 800)
    assert.isNotNull(reservation.balancePaidAt)
  })
})
