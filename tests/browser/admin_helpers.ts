import type { FakeMailer } from '@adonisjs/mail'
import type { Browser, BrowserContext, Locator, Page } from 'playwright'

/** Décor commun des parcours du back-office et des portails (#1272). */

export { createPlatformAdmin, journal } from '#tests/functional/admin/impersonation_helpers'

type Messages = FakeMailer['messages']

/** Adresse locale (chemin + requête) du premier lien de l'e-mail reçu par `to`. */
export function linkSentTo(messages: Messages, to: string): string {
  const message = messages.sent().find((sent) => sent.hasTo(to))
  if (!message) throw new Error(`Aucun e-mail envoyé à ${to}`)
  const { text } = message.toObject().message as { text?: string }
  const link = text?.match(/https?:\/\/\S+/)?.[0]
  if (!link) throw new Error(`Aucun lien dans l'e-mail envoyé à ${to}`)
  const { pathname, search } = new URL(link)
  return `${pathname}${search}`
}

/** Clique un bouton, puis confirme dans la boîte de dialogue qu'il ouvre. */
export async function clickAndConfirm(page: Page, action: string, confirm: string): Promise<void> {
  await page.getByRole('button', { name: action, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: confirm, exact: true }).click()
}

/** Ouvre une rubrique du back-office par sa barre latérale. */
export async function openAdminSection(page: Page, name: string, path: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Back office sections' })
    .getByRole('link', { name, exact: true })
    .click()
  await page.waitForURL(`**${path}`)
}

/**
 * Un second navigateur (autre utilisateur, ou visiteur anonyme), pour garder
 * ouverte la session du premier. À fermer par le test.
 */
export function openSecondBrowser(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({
    baseURL: `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`,
  })
}

/**
 * Liste déroulante repérée par l'une de ses options : les filtres du
 * back-office n'ont pas d'`id`, leur `<label>` ne les nomme donc pas.
 */
export function selectOffering(page: Page, value: string): Locator {
  return page.locator('select').filter({ has: page.locator(`option[value="${value}"]`) })
}
