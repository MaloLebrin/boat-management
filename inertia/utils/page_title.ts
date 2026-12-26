import { appBrandOf, type BrandedPage } from '~/utils/app_brand'
import { APP_NAME } from '#shared/constants/brand'

/**
 * Template du `<title>` Inertia, partagé par le client (`inertia/app.ts`) et le
 * SSR (`inertia/ssr.ts`). Avant, seul le client l'appliquait : Google lisait un
 * titre sans marque quand l'utilisateur en voyait un autre après hydratation.
 * Les pages passent donc un titre **sans** la marque, le suffixe l'ajoute.
 */
export const APP_TITLE = APP_NAME

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char])
}

/**
 * Inertia insère le retour de ce callback **tel quel** dans `<title>…</title>`
 * (le titre reçu est déjà échappé par `<Head>`) : le nom personnalisé, saisi
 * par un client, s'échappe donc ici (#1285).
 */
export function pageTitle(title: string | undefined | null, page: BrandedPage = {}): string {
  const appName = escapeHtml(appBrandOf(page).name)
  return title ? `${title} - ${appName}` : appName
}
