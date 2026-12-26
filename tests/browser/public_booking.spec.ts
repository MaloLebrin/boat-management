import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import BoatPricing from '#models/boat_pricing'
import BoatReservation from '#models/boat_reservation'
import { createBoatForUser, createCharterAdminUser } from '#tests/browser/helpers'
import { ANONYMOUS_CONTEXT } from '#tests/browser/rental_helpers'
import { truncateDb } from '#tests/utils/db'

async function decor(publicBookingEnabled: boolean) {
  const user = await createCharterAdminUser()
  await user.load('organization')
  const boat = await createBoatForUser(user, {
    name: 'Ondine',
    publicBookingEnabled,
    ...(publicBookingEnabled ? { publicBookingSlug: 'ondine' } : {}),
  })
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
  return { user, boat, fleetUrl: `/book/${user.organization.slug}` }
}

test.group('E2E · Réservation publique', (group) => {
  group.each.setup(() => truncateDb())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })

  test('un visiteur choisit un bateau, ses dates et envoie sa demande', async ({
    browser,
    assert,
    cleanup,
  }) => {
    const { messages } = mail.fake()
    const { boat, fleetUrl } = await decor(true)
    const context = await browser.newContext(ANONYMOUS_CONTEXT)
    cleanup(() => context.close())
    const page = await context.newPage()

    await page.goto(fleetUrl)
    await page.waitForLoadState('networkidle')
    await page.getByRole('link', { name: 'Ondine' }).click()
    await page.waitForURL(`**${fleetUrl}/ondine`)

    // Le mois suivant celui qu'ouvre le calendrier : ses jours sont tous à venir.
    const calendar = page.locator('[data-testid="public-booking-calendar"]')
    const opened = await calendar.locator('[data-day$="-10"]').getAttribute('data-day')
    await calendar.getByRole('button', { name: 'Next month' }).click()
    await calendar.locator(`[data-day="${opened}"]`).waitFor({ state: 'detached' })
    const startsOn = await calendar.locator('[data-day$="-10"]').getAttribute('data-day')
    const endsOn = await calendar.locator('[data-day$="-14"]').getAttribute('data-day')
    await calendar.locator(`[data-day="${startsOn}"]`).click()
    await calendar.locator(`[data-day="${endsOn}"]`).click()
    // Devis calculé par le serveur : quatre jours à 200 €.
    await page
      .locator('[data-testid="public-booking-total"]')
      .filter({ hasText: '€800.00' })
      .waitFor()

    await page.getByLabel('Full name').fill('Claire Dubois')
    await page.locator('#booking-email').fill('claire@example.com')
    await page.getByLabel('Message to the company').fill('Nous serons 4 à bord.')
    await page.locator('#booking-consent').check()
    await page.getByRole('button', { name: 'Send my request' }).click()
    await page.locator('[data-testid="public-booking-submitted"]').waitFor()

    const reservation = await BoatReservation.findByOrFail('clientEmail', 'claire@example.com')
    assert.equal(reservation.boatId, boat.id)
    assert.equal(reservation.status, 'option')
    assert.equal(reservation.source, 'public')
    assert.equal(reservation.startsAt.setZone('Europe/Paris').toISODate(), startsOn)
    assert.equal(reservation.endsAt.setZone('Europe/Paris').toISODate(), endsOn)
    messages.assertSent((message) => message.hasTo('claire@example.com'))
  })

  test('le loueur ouvre la page de son bateau, un visiteur peut la voir', async ({
    browserContext,
    browser,
    visit,
    assert,
    cleanup,
  }) => {
    const { user, boat, fleetUrl } = await decor(false)
    const context = await browser.newContext(ANONYMOUS_CONTEXT)
    cleanup(() => context.close())
    const visitor = await context.newPage()
    await visitor.goto(fleetUrl)
    assert.equal(await visitor.getByRole('link', { name: 'Ondine' }).count(), 0)

    await browserContext.loginAs(user)
    const page = await visit(`/boats/${boat.id}/reservations`)
    await page.waitForLoadState('networkidle')
    const card = page.locator('[data-testid="boat-public-booking"]')
    await card.getByRole('switch').click()
    const publicUrl = await card.getByRole('link', { name: 'View page' }).getAttribute('href')

    await boat.refresh()
    assert.isTrue(boat.publicBookingEnabled)
    assert.isTrue(publicUrl!.endsWith(`${fleetUrl}/${boat.publicBookingSlug}`))
    await visitor.goto(publicUrl!)
    await visitor.getByRole('heading', { level: 1, name: 'Ondine' }).waitFor()
  })
})
