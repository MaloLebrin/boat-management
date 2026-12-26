import { readFile } from 'node:fs/promises'
import mail from '@adonisjs/mail/services/main'
import type { Page } from 'playwright'

/** Aides du lot « compte et organisation » (#1271). */

const BASE_URL = `http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || '3333'}`

interface SentEmail {
  subject: string
  text: string
}

export interface FakeMailbox {
  /** E-mails partis vers cette adresse, dans l'ordre. */
  to(address: string): SentEmail[]
  /**
   * Chemin du lien reçu, sans son origine : elle vient d'`APP_URL`, qui peut
   * différer de l'hôte servi au navigateur (cookies perdus).
   */
  linkFor(address: string, path: string): string
}

/** Boîte aux lettres en mémoire. À poser en `each.setup`, avec `mail.restore()` au retour. */
export function openMailbox(): FakeMailbox {
  const { messages } = mail.fake()
  const to = (address: string): SentEmail[] =>
    messages
      .sent()
      .filter((message) => message.hasTo(address))
      .map((message) => {
        const { subject, text } = message.toObject().message
        return { subject: String(subject), text: String(text) }
      })

  return {
    to,
    linkFor(address, path) {
      const texts = to(address).map((email) => email.text)
      const urls = texts
        .flatMap((text) => text.match(/https?:\/\/\S+/g) ?? [])
        .map((u) => new URL(u))
      const link = urls.findLast((url) => url.pathname === path)
      if (!link) throw new Error(`Aucun lien ${path} reçu par ${address}`)
      return `${link.pathname}${link.search}`
    },
  }
}

export async function open(page: Page, path: string): Promise<void> {
  await page.goto(`${BASE_URL}${path}`)
  await page.waitForLoadState('networkidle')
}

/** Attend le message affiché après une action : la réponse du serveur est arrivée. */
export async function waitForMessage(page: Page, message: string): Promise<void> {
  await page.getByText(message).first().waitFor()
}

/** Change d'onglet des réglages par le menu latéral. */
export async function openSettingsSection(page: Page, name: string, path: string): Promise<void> {
  await page.locator('main').getByRole('link', { name, exact: true }).click()
  await page.waitForURL(`**${path}`)
  await page.waitForLoadState('networkidle')
}

export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.locator('main').getByRole('button', { name: 'Login', exact: true }).click()
}

export async function signOut(page: Page): Promise<void> {
  await page.locator('form[action="/logout"] button[type="submit"]').first().click()
  await page.waitForURL('**/login')
  await page.waitForLoadState('networkidle')
}

/** Clique, attend un vrai téléchargement et rend le fichier écrit sur le disque. */
export async function downloadFrom(
  page: Page,
  click: () => Promise<void>
): Promise<{ filename: string; content: string }> {
  const started = page.waitForEvent('download')
  await click()
  const download = await started
  return {
    filename: download.suggestedFilename(),
    content: await readFile(await download.path(), 'utf8'),
  }
}
