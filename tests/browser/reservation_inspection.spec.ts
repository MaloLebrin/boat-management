import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import type { Page } from 'playwright'
import BoatInspection from '#models/boat_inspection'
import BoatInspectionItem from '#models/boat_inspection_item'
import BoatInspectionSignature from '#models/boat_inspection_signature'
import { BoatInspectionFactory } from '#database/factories/boat_inspection_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { createBoatForUser, createCharterAdminUser } from '#tests/browser/helpers'
import { field, instantOf, upcomingDay } from '#tests/browser/rental_helpers'
import { restoreCloudinary, swapFakeCloudinary } from '#tests/support/fakes'
import { truncateDb } from '#tests/utils/db'

async function decor() {
  const user = await createCharterAdminUser()
  const organizationId = user.organizationId!
  const boat = await createBoatForUser(user, { name: 'Ondine', propulsionType: 'motorboat' })
  const reservation = await BoatReservationFactory.merge({
    boatId: boat.id,
    organizationId,
    status: 'confirmed',
    clientName: 'Camille Voile',
    clientEmail: 'camille@example.com',
  }).create()
  const url = `/boats/${boat.id}/reservations/${reservation.id}/inspection`
  return { user, organizationId, boat, reservation, url }
}

/** Les deux panneaux portent le même formulaire : le départ d'abord, puis le retour. */
function inspectionForm(page: Page, kind: 'checkout' | 'checkin') {
  return page
    .locator('form')
    .filter({ hasText: 'Fuel level (%)' })
    .nth(kind === 'checkout' ? 0 : 1)
}

async function sign(page: Page, canvasId: string) {
  const pad = page.locator(canvasId)
  await pad.hover({ position: { x: 40, y: 90 } })
  await page.mouse.down()
  await pad.hover({ position: { x: 160, y: 60 } })
  await page.mouse.up()
}

test.group('E2E · États des lieux', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    swapFakeCloudinary()
    return () => restoreCloudinary()
  })
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('saisir le départ puis le retour affiche la comparaison', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, boat, reservation } = await decor()
    await browserContext.loginAs(user)

    const page = await visit(`/boats/${boat.id}/reservations`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Inspection for Camille Voile' }).click()
    await page.waitForURL(`**/reservations/${reservation.id}/inspection`)
    await page.getByText('Fill in both inspections to see the comparison.').waitFor()

    const checkoutAt = `${upcomingDay(10)}T10:30`
    const checkout = inspectionForm(page, 'checkout')
    await field(checkout, 'Recorded at').fill(checkoutAt)
    await field(checkout, 'Fuel level (%)').fill('90')
    await field(checkout, 'Engine hours').fill('120.5')
    await field(checkout, 'Notes (optional)').fill('Coque propre au départ')
    await checkout.getByRole('button', { name: 'Save' }).click()
    await page.getByText('Draft: not signed yet.').waitFor()

    const checkin = inspectionForm(page, 'checkin')
    await field(checkin, 'Recorded at').fill(`${upcomingDay(14)}T17:00`)
    await field(checkin, 'Fuel level (%)').fill('35')
    await field(checkin, 'Engine hours').fill('142')
    await checkin.getByRole('button', { name: 'Save' }).click()
    await page.getByText('90% → 35%').waitFor()

    const inspections = await BoatInspection.query().where('reservationId', reservation.id)
    assert.lengthOf(inspections, 2)
    const departure = inspections.find((i) => i.kind === 'checkout')!
    assert.equal(departure.performedAt.toMillis(), await instantOf(page, checkoutAt))
    assert.equal(departure.fuelLevel, 90)
    assert.equal(Number(departure.engineHours), 120.5)
    assert.equal(departure.notes, 'Coque propre au départ')
    const back = inspections.find((i) => i.kind === 'checkin')!
    assert.equal(back.fuelLevel, 35)
    assert.equal(Number(back.engineHours), 142)
  })

  test('cliquer un libellé donne le focus au champ de son propre panneau (#1280)', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, url } = await decor()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    for (const kind of ['checkout', 'checkin'] as const) {
      const form = inspectionForm(page, kind)
      for (const label of ['Recorded at', 'Fuel level (%)', 'Engine hours', 'Notes (optional)']) {
        await form.getByText(label, { exact: true }).click()
        const focused = await field(form, label).evaluate((el) => el.matches(':focus'))
        assert.isTrue(focused, `${kind} · ${label}`)
      }
    }
  })

  test('relever un dommage, corriger le carburant et supprimer', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { user, organizationId, reservation, url } = await decor()
    const inspection = await BoatInspectionFactory.merge({
      organizationId,
      reservationId: reservation.id,
      fuelLevel: 80,
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    const hull = page
      .getByRole('listitem')
      .filter({ hasText: 'Hull condition (impacts, scratches, gelcoat)' })
    await hull.getByRole('button', { name: 'Damage' }).click()
    await hull.locator('textarea').fill('Rayure bâbord')
    await hull.getByRole('button', { name: 'Save' }).click()
    await hull.getByText('Rayure bâbord').waitFor()
    await hull.locator('textarea').waitFor({ state: 'detached' })

    const item = await BoatInspectionItem.findByOrFail('boatInspectionId', inspection.id)
    assert.equal(item.itemKey, 'hull_deck.hull_condition')
    assert.equal(item.state, 'damage')
    assert.equal(item.note, 'Rayure bâbord')

    const checkout = inspectionForm(page, 'checkout')
    await field(checkout, 'Fuel level (%)').fill('65')
    await checkout.getByRole('button', { name: 'Save' }).click()
    await page.getByText('Inspection updated.').waitFor()
    await inspection.refresh()
    assert.equal(inspection.fuelLevel, 65)

    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByText('Draft: not signed yet.').waitFor({ state: 'detached' })
    assert.isNull(await BoatInspection.find(inspection.id))
  })

  test('faire signer sur place fige le document, puis il part au client', async ({
    browserContext,
    visit,
    assert,
  }) => {
    const { messages } = mail.fake()
    const { user, organizationId, reservation, url } = await decor()
    const inspection = await BoatInspectionFactory.merge({
      organizationId,
      reservationId: reservation.id,
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(url)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Have it signed' }).click()
    const dialog = page.getByRole('dialog', { name: 'Have the inspection signed' })
    const submit = dialog.getByRole('button', { name: 'Sign and lock' })
    assert.isTrue(await submit.isDisabled())
    await sign(page, '#inspection-signature-client')
    await sign(page, '#inspection-signature-staff')
    await submit.click()

    await page.getByText(/^Signed on /).waitFor()
    // Figé : seul le formulaire du retour, pas encore saisi, reste modifiable.
    assert.equal(await page.locator('form').filter({ hasText: 'Fuel level (%)' }).count(), 1)
    await inspection.refresh()
    assert.isNotNull(inspection.lockedAt)
    const signatures = await BoatInspectionSignature.query()
      .where('boatInspectionId', inspection.id)
      .orderBy('role')
    assert.deepEqual(
      signatures.map((signature) => signature.role),
      ['client', 'staff']
    )
    assert.equal(signatures[0].signerName, 'Camille Voile')

    messages.assertNoneSent()
    await page.getByRole('button', { name: 'Send to client' }).click()
    await page.getByText(/^Sent to the client on /).waitFor()
    messages.assertSent((message) => message.hasTo('camille@example.com'))
    await inspection.refresh()
    assert.isNotNull(inspection.sentAt)
  })
})
