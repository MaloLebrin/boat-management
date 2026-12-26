import { DateTime } from 'luxon'
import type { Locator, Page } from 'playwright'

/** Base des contextes créés à la main (visiteur sans session). */
export const ANONYMOUS_CONTEXT = {
  baseURL: `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`,
}

/**
 * Champ désigné par son libellé visible. Écrit avant #1279, quand `BaseField`
 * sans `id` rendait un `<label>` rattaché à aucun contrôle ; `getByLabel`
 * convient aux nouveaux tests.
 */
export function field(scope: Page | Locator, label: string): Locator {
  return scope
    .locator(`xpath=.//label[normalize-space(.)="${label}"]/ancestor::div[2]`)
    .locator('input, select, textarea')
}

/**
 * Le jour `day` (28 au plus) du mois après le mois prochain : toujours à venir,
 * et deux jours du même appel restent dans le même mois.
 */
export function upcomingDay(day: number): string {
  return DateTime.utc().startOf('month').plus({ months: 2 }).set({ day }).toISODate()
}

/** Instant UTC (ms) d'une heure murale saisie dans un `datetime-local`. */
export async function instantOf(page: Page, wallClock: string): Promise<number> {
  return Number(await page.evaluate(`new Date('${wallClock}').getTime()`))
}

/** Remplace une page de Stripe : le navigateur y arrive sans sortir sur le réseau. */
export async function interceptStripe(page: Page): Promise<void> {
  await page.route(/^https:\/\/(checkout|connect)\.stripe\.test\//, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<link rel="icon" href="data:,"><h1>Stripe</h1>',
    })
  )
}
