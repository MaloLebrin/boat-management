import { readFile } from 'node:fs/promises'
import type { Download, Locator, Page } from 'playwright'

/** PNG 1×1 : décodable par Chromium et accepté par le validateur d'images. */
export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)

/** Attend l'hydratation : avant elle, un clic ne déclenche rien. */
export async function gotoHydrated(page: Page, url: string): Promise<void> {
  await page.goto(url)
  await page.waitForLoadState('networkidle')
}

/**
 * Ouvre un onglet de la fiche bateau. Sert aussi à y revenir après un ajout :
 * plusieurs formulaires renvoient sur l'aperçu, pas sur l'onglet de départ.
 */
export async function openBoatTab(page: Page, boatId: number, tab: string): Promise<void> {
  await gotoHydrated(page, `/boats/${boatId}?tab=${tab}`)
}

/** Bouton du contenu principal, par nom accessible exact. */
export function mainButton(page: Page, name: string): Locator {
  return page.getByRole('main').getByRole('button', { name, exact: true })
}

/** Ligne de liste (`listitem`) du contenu principal qui contient `text`. */
export function mainRow(page: Page, text: string): Locator {
  return page.getByRole('main').getByRole('listitem').filter({ hasText: text })
}

/**
 * Champ désigné par son libellé visible.
 *
 * `BaseField` ne relie le `<label>` au contrôle que si l'appelant fournit un
 * `id` ; plusieurs formulaires (budget, inventaire, commandes, papiers du
 * bateau) n'en passent pas, et `getByLabel` ne les trouve donc pas.
 */
export function fieldByLabel(scope: Locator, label: string): Locator {
  return scope
    .locator('label')
    .filter({ hasText: new RegExp(`^\\s*${label.replace(/[()/.*+?]/g, '\\$&')}\\s*$`) })
    .locator('xpath=ancestor::div[2]')
    .locator('input, select, textarea')
    .first()
}

/**
 * Soumet une modale et attend sa fermeture. La fermeture ne prouve pas la
 * réussite : sur la fiche bateau, un refus de validation referme aussi la
 * modale. C'est à l'appelant de vérifier ce qui a été enregistré.
 */
export async function submitDialog(page: Page, buttonName: string): Promise<void> {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: buttonName, exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
}

/** Contenu texte d'un téléchargement attendu par `page.waitForEvent('download')`. */
export async function readDownload(downloading: Promise<Download>): Promise<string> {
  const download = await downloading
  const path = await download.path()
  return readFile(path, 'utf8')
}

/** Accepte le prochain `window.confirm()` (Playwright le refuse par défaut). */
export function acceptNextConfirm(page: Page): void {
  page.once('dialog', (dialog) => void dialog.accept())
}

/**
 * Sert les vignettes du faux Cloudinary depuis le test : leurs URL pointent
 * vers le vrai CDN, que le navigateur irait sinon interroger.
 */
export async function stubCloudinaryImages(page: Page): Promise<void> {
  await page.route('https://res.cloudinary.com/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PNG_1PX })
  )
}
