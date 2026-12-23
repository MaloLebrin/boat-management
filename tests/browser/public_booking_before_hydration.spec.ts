import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import { DateTime } from 'luxon'
import BoatPricing from '#models/boat_pricing'
import BoatReservation from '#models/boat_reservation'
import { BoatFactory } from '#database/factories/boat_factory'
import { createCharterAdminUser } from '#tests/functional/helpers'
import { truncateDb } from '#tests/utils/db'

/**
 * Demande de réservation commencée avant l'hydratation (#1252), sur une
 * connexion lente : la saisie reste à l'écran et part avec la demande.
 */
const BASE_URL = `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`

// Évalué en chaîne : le tsconfig backend n'embarque pas la lib DOM.
const IS_HYDRATED = `Boolean(document.querySelector('#app')?.__vue_app__)`

/** Adresse de la page d'un bateau ouvert, dates déjà choisies. */
async function bookingUrl(): Promise<string> {
  const user = await createCharterAdminUser()
  await user.load('organization')
  const boat = await BoatFactory.merge({
    organizationId: user.organizationId!,
    name: 'Ondine',
    publicBookingEnabled: true,
    publicBookingSlug: 'ondine',
  }).create()
  await BoatPricing.create({
    organizationId: user.organizationId!,
    boatId: boat.id,
    baseDailyPrice: '200',
    baseWeeklyPrice: null,
    depositAmount: null,
    minDays: null,
    maxDays: null,
    currency: 'EUR',
  })
  const day = (days: number) => DateTime.now().setZone('Europe/Paris').plus({ days }).toISODate()!
  return `/book/${user.organization!.slug}/ondine?startsOn=${day(20)}&endsOn=${day(24)}`
}

test.group("E2E · Réservation publique avant l'hydratation (#1252)", (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test("la saisie faite avant l'hydratation est gardée et envoyée", async ({ browser, assert }) => {
    const context = await browser.newContext({ baseURL: BASE_URL })
    const page = await context.newPage()
    let release = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route(
      (url) => url.pathname.endsWith('/inertia/app.ts'),
      async (route) => {
        await released
        await route.continue()
      }
    )
    await page.goto(await bookingUrl(), { waitUntil: 'commit' })
    await page.fill('#booking-name', 'Claire Dubois')
    await page.fill('#booking-email', 'claire@example.com')
    await page.fill('#booking-phone', '06 12 34 56 78')
    await page.fill('#booking-message', 'Nous serons 4 à bord.')
    await page.locator('#booking-consent').check()
    assert.isFalse(await page.evaluate(IS_HYDRATED))

    release()
    await page.waitForFunction(IS_HYDRATED)

    assert.equal(await page.inputValue('#booking-name'), 'Claire Dubois')
    assert.equal(await page.inputValue('#booking-email'), 'claire@example.com')
    assert.equal(await page.inputValue('#booking-phone'), '06 12 34 56 78')
    assert.equal(await page.inputValue('#booking-message'), 'Nous serons 4 à bord.')
    assert.isTrue(await page.locator('#booking-consent').isChecked())

    await page.click('[data-testid="public-booking-submit"]')
    await page.locator('[data-testid="public-booking-submitted"]').waitFor()

    const reservation = await BoatReservation.findByOrFail('clientEmail', 'claire@example.com')
    assert.equal(reservation.clientName, 'Claire Dubois')
    assert.equal(reservation.clientPhone, '06 12 34 56 78')
    assert.equal(reservation.notes, 'Nous serons 4 à bord.')
    await context.close()
  })
})
